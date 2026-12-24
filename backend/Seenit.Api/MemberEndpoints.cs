namespace Seenit.Api;

public record ReviewRequest(int? Rating, string? ReviewText, string? WatchDate);

public static class MemberEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        // ---------- reviews ----------

        api.MapPost("/content/{id:int}/review", async (int id, ReviewRequest r, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var (rating, text, watchDate) = ValidateReview(r);
            await EnsureContentExists(db, id);

            var already = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM review WHERE user_id = @uid AND content_id = @id)",
                new { uid = user.UserId, id });
            if (already) throw new ApiError(409, "You already reviewed this title, please edit it.");

            var review = await db.QueryOneAsync("""
                INSERT INTO review (user_id, content_id, rating, review_text, watch_date)
                VALUES (@uid, @id, @rating, @text, @watchDate)
                RETURNING review_id, rating, review_text, watch_date
                """, new { uid = user.UserId, id, rating, text, watchDate });
            return Results.Json(review, statusCode: 201);
        });

        api.MapPut("/content/{id:int}/review", async (int id, ReviewRequest r, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var (rating, text, watchDate) = ValidateReview(r);

            var review = await db.QueryOneAsync("""
                UPDATE review SET rating = @rating, review_text = @text, watch_date = @watchDate
                WHERE user_id = @uid AND content_id = @id
                RETURNING review_id, rating, review_text, watch_date
                """, new { uid = user.UserId, id, rating, text, watchDate });
            return review == null
                ? throw new ApiError(404, "You have not reviewed this title yet.")
                : Results.Ok(review);
        });

        api.MapDelete("/content/{id:int}/review", async (int id, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var n = await db.ExecuteAsync(
                "DELETE FROM review WHERE user_id = @uid AND content_id = @id",
                new { uid = user.UserId, id });
            if (n == 0) throw new ApiError(404, "You have not reviewed this title yet.");
            return Results.NoContent();
        });

        // ---------- episode tracking ----------

        api.MapPost("/episodes/{episodeId:int}/watched", async (int episodeId, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var exists = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM episode WHERE episode_id = @episodeId)", new { episodeId });
            if (!exists) throw new ApiError(404, "Episode not found.");

            var already = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM watched_episode WHERE user_id = @uid AND episode_id = @episodeId)",
                new { uid = user.UserId, episodeId });
            if (already) throw new ApiError(409, "This episode is already marked as watched.");

            // episodes are watched in order: every earlier episode of the series must be watched first
            var skipped = await db.ScalarAsync<bool>("""
                SELECT EXISTS (
                    SELECT 1 FROM episode e
                    JOIN episode t ON t.content_id = e.content_id
                    WHERE t.episode_id = @episodeId
                      AND (e.season_no, e.episode_no) < (t.season_no, t.episode_no)
                      AND NOT EXISTS (SELECT 1 FROM watched_episode w
                                      WHERE w.episode_id = e.episode_id AND w.user_id = @uid))
                """, new { uid = user.UserId, episodeId });
            if (skipped) throw new ApiError(409, "Please mark the earlier episodes first.");

            await db.ExecuteAsync(
                "INSERT INTO watched_episode (user_id, episode_id, watched_date) VALUES (@uid, @episodeId, CURRENT_DATE)",
                new { uid = user.UserId, episodeId });
            return Results.StatusCode(201);
        });

        api.MapDelete("/episodes/{episodeId:int}/watched", async (int episodeId, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            // only the last watched episode can be unmarked, so no gap appears
            var laterWatched = await db.ScalarAsync<bool>("""
                SELECT EXISTS (
                    SELECT 1 FROM episode e
                    JOIN episode t ON t.content_id = e.content_id
                    JOIN watched_episode w ON w.episode_id = e.episode_id AND w.user_id = @uid
                    WHERE t.episode_id = @episodeId
                      AND (e.season_no, e.episode_no) > (t.season_no, t.episode_no))
                """, new { uid = user.UserId, episodeId });
            if (laterWatched) throw new ApiError(409, "Please unmark the later episodes first.");

            var n = await db.ExecuteAsync(
                "DELETE FROM watched_episode WHERE user_id = @uid AND episode_id = @episodeId",
                new { uid = user.UserId, episodeId });
            if (n == 0) throw new ApiError(404, "This episode is not marked as watched.");
            return Results.NoContent();
        });

        api.MapPost("/content/{contentId:int}/watched-all", async (int contentId, int? season, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            await EnsureContentExists(db, contentId);
            if (season is not null)
            {
                var earlierMissing = await db.ScalarAsync<bool>("""
                    SELECT EXISTS (
                        SELECT 1 FROM episode e
                        WHERE e.content_id = @contentId AND e.season_no < @season
                          AND NOT EXISTS (SELECT 1 FROM watched_episode w
                                          WHERE w.episode_id = e.episode_id AND w.user_id = @uid))
                    """, new { uid = user.UserId, contentId, season = season.Value });
                if (earlierMissing) throw new ApiError(409, "Please finish the earlier seasons first.");

                // one season: handled by the stored procedure
                await db.ExecuteAsync("CALL sp_mark_season_watched(@uid, @contentId, @season)",
                    new { uid = user.UserId, contentId, season = season.Value });
                return Results.Ok(new { season });
            }
            var added = await db.ExecuteAsync("""
                INSERT INTO watched_episode (user_id, episode_id, watched_date)
                SELECT @uid, e.episode_id, CURRENT_DATE
                FROM episode e
                WHERE e.content_id = @contentId
                ON CONFLICT (user_id, episode_id) DO NOTHING
                """, new { uid = user.UserId, contentId });
            return Results.Ok(new { added });
        });

        api.MapGet("/series/{id:int}/progress", async (int id, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            await EnsureContentExists(db, id);
            return Results.Ok(await ProgressAsync(db, user.UserId, id));
        });

        // ---------- watchlist ----------

        api.MapGet("/watchlist", async (HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            return Results.Ok(await WatchlistAsync(db, user.UserId));
        });

        api.MapPost("/watchlist/{contentId:int}", async (int contentId, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            await EnsureContentExists(db, contentId);
            var already = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM watchlist WHERE user_id = @uid AND content_id = @contentId)",
                new { uid = user.UserId, contentId });
            if (already) throw new ApiError(409, "This title is already in your watchlist.");

            await db.ExecuteAsync(
                "INSERT INTO watchlist (user_id, content_id) VALUES (@uid, @contentId)",
                new { uid = user.UserId, contentId });
            return Results.StatusCode(201);
        });

        api.MapDelete("/watchlist/{contentId:int}", async (int contentId, HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var n = await db.ExecuteAsync(
                "DELETE FROM watchlist WHERE user_id = @uid AND content_id = @contentId",
                new { uid = user.UserId, contentId });
            if (n == 0) throw new ApiError(404, "This title is not in your watchlist.");
            return Results.NoContent();
        });

        // ---------- profile ----------

        api.MapGet("/profile", async (HttpContext ctx, Db db) =>
        {
            var user = Auth.RequireUser(ctx);
            var uid = user.UserId;

            var me = await db.QueryOneAsync(
                "SELECT user_id, username, email, role, join_date FROM app_user WHERE user_id = @uid",
                new { uid }) ?? throw new ApiError(401, "Please log in again.");

            var reviews = await db.QueryAsync("""
                SELECT r.review_id, r.content_id, c.title, c.content_type AS type, c.poster_url,
                       r.rating, r.review_text, r.watch_date, r.created_at
                FROM review r JOIN content c ON c.content_id = r.content_id
                WHERE r.user_id = @uid
                ORDER BY r.created_at DESC
                """, new { uid });

            var series = await db.QueryAsync("""
                SELECT s.content_id AS id, s.title, c.poster_url, s.watched, s.total,
                       n.season_no AS next_season, n.episode_no AS next_episode, n.title AS next_title
                FROM v_series_progress s
                JOIN content c ON c.content_id = s.content_id
                LEFT JOIN LATERAL (
                    SELECT e2.season_no, e2.episode_no, e2.title
                    FROM episode e2
                    WHERE e2.content_id = s.content_id
                      AND NOT EXISTS (SELECT 1 FROM watched_episode w2
                                      WHERE w2.episode_id = e2.episode_id AND w2.user_id = @uid)
                    ORDER BY e2.season_no, e2.episode_no
                    LIMIT 1
                ) n ON true
                WHERE s.user_id = @uid
                ORDER BY s.title
                """, new { uid });

            return Results.Ok(new { user = me, reviews, watchlist = await WatchlistAsync(db, uid), series });
        });
    }

    // ---------- helpers ----------

    public static async Task<object> ProgressAsync(Db db, int uid, int contentId)
    {
        var counts = await db.QueryOneAsync("""
            SELECT COUNT(e.episode_id) AS total, COUNT(w.episode_id) AS watched
            FROM episode e
            LEFT JOIN watched_episode w ON w.episode_id = e.episode_id AND w.user_id = @uid
            WHERE e.content_id = @contentId
            """, new { uid, contentId });

        var next = await db.QueryOneAsync("""
            SELECT e.season_no AS season, e.episode_no AS episode, e.title
            FROM episode e
            WHERE e.content_id = @contentId
              AND NOT EXISTS (SELECT 1 FROM watched_episode w
                              WHERE w.episode_id = e.episode_id AND w.user_id = @uid)
            ORDER BY e.season_no, e.episode_no
            LIMIT 1
            """, new { uid, contentId });

        return new { watched = counts!["watched"], total = counts["total"], nextEpisode = next };
    }

    private static Task<List<Dictionary<string, object?>>> WatchlistAsync(Db db, int uid) =>
        db.QueryAsync("""
            SELECT c.content_id AS id, c.title, c.content_type AS type, c.release_year AS year,
                   c.poster_url, p.name AS platform, w.added_date
            FROM watchlist w
            JOIN content c ON c.content_id = w.content_id
            JOIN platform p ON p.platform_id = c.platform_id
            WHERE w.user_id = @uid
            ORDER BY w.added_date DESC, c.title
            """, new { uid });

    public static async Task EnsureContentExists(Db db, int id)
    {
        var exists = await db.ScalarAsync<bool>(
            "SELECT EXISTS (SELECT 1 FROM content WHERE content_id = @id)", new { id });
        if (!exists) throw new ApiError(404, "Title not found.");
    }

    private static (int rating, string? text, DateOnly? watchDate) ValidateReview(ReviewRequest r)
    {
        if (r.Rating is null or < 1 or > 5)
            throw new ApiError(400, "Rating must be between 1 and 5.");

        var text = string.IsNullOrWhiteSpace(r.ReviewText) ? null : r.ReviewText.Trim();
        if (text is { Length: > 5000 })
            throw new ApiError(400, "Review text is too long (max 5000 characters).");

        DateOnly? watchDate = null;
        if (!string.IsNullOrWhiteSpace(r.WatchDate))
        {
            if (!DateOnly.TryParse(r.WatchDate, System.Globalization.CultureInfo.InvariantCulture, out var d))
                throw new ApiError(400, "Watch date is not a valid date.");
            if (d > DateOnly.FromDateTime(DateTime.Now))
                throw new ApiError(400, "Watch date cannot be in the future.");
            watchDate = d;
        }
        return (r.Rating.Value, text, watchDate);
    }
}
