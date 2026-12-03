namespace Seenit.Api;

public record EpisodeRequest(int? SeasonNo, int? EpisodeNo, string? Title, int? DurationMin);
public record ContentRequest(string? Title, string? Type, int? ReleaseYear, string? Description, int? DurationMin,
                             string? PosterUrl, int? PlatformId, int[]? GenreIds, List<EpisodeRequest>? Episodes);
public record NameRequest(string? Name, string? Website);

/// <summary>Catalogue management. Every endpoint calls Auth.RequireAdmin (401 not logged in, 403 not admin).</summary>
public static class AdminEndpoints
{
    public static void Map(RouteGroupBuilder admin)
    {
        // ---------- titles ----------

        admin.MapPost("/content", async (ContentRequest r, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var c = ValidateContent(r, isNew: true);
            var episodes = r.Episodes ?? new List<EpisodeRequest>();
            if (c.Type == "movie" && episodes.Count > 0)
                throw new ApiError(400, "Episodes can only be added to series.");
            foreach (var e in episodes) ValidateEpisode(e);
            await EnsurePlatform(db, c.PlatformId);

            // content + genres + episodes in ONE transaction
            var id = await db.TransactionAsync(async tx =>
            {
                var newId = await tx.ScalarAsync<int>("""
                    INSERT INTO content (title, content_type, release_year, description, duration_min, poster_url, platform_id)
                    VALUES (@title, @type, @year, @description, @duration, @poster, @platformId)
                    RETURNING content_id
                    """, new { title = c.Title, type = c.Type, year = c.Year, description = c.Description,
                               duration = c.Duration, poster = c.Poster, platformId = c.PlatformId });

                await tx.ExecuteAsync("""
                    INSERT INTO content_genre (content_id, genre_id)
                    SELECT @id, g.genre_id FROM genre g WHERE g.genre_id = ANY(@genreIds)
                    """, new { id = newId, genreIds = c.GenreIds });

                foreach (var e in episodes)
                {
                    await tx.ExecuteAsync("""
                        INSERT INTO episode (content_id, content_type, season_no, episode_no, title, duration_min)
                        VALUES (@id, 'series', @season, @episode, @title, @duration)
                        """, new { id = newId, season = e.SeasonNo, episode = e.EpisodeNo,
                                   title = Clean(e.Title), duration = e.DurationMin });
                }
                return newId;
            });
            return Results.Json(new { id }, statusCode: 201);
        });

        admin.MapPut("/content/{id:int}", async (int id, ContentRequest r, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            await MemberEndpoints.EnsureContentExists(db, id);
            var c = ValidateContent(r, isNew: false);
            await EnsurePlatform(db, c.PlatformId);

            // content type is not changed here (episodes depend on it)
            await db.TransactionAsync(async tx =>
            {
                await tx.ExecuteAsync("""
                    UPDATE content
                    SET title = @title, release_year = @year, description = @description,
                        duration_min = @duration, poster_url = @poster, platform_id = @platformId
                    WHERE content_id = @id
                    """, new { id, title = c.Title, year = c.Year, description = c.Description,
                               duration = c.Duration, poster = c.Poster, platformId = c.PlatformId });
                await tx.ExecuteAsync("DELETE FROM content_genre WHERE content_id = @id", new { id });
                await tx.ExecuteAsync("""
                    INSERT INTO content_genre (content_id, genre_id)
                    SELECT @id, g.genre_id FROM genre g WHERE g.genre_id = ANY(@genreIds)
                    """, new { id, genreIds = c.GenreIds });
                return 0;
            });
            return Results.Ok(new { id });
        });

        admin.MapDelete("/content/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var n = await db.ExecuteAsync("DELETE FROM content WHERE content_id = @id", new { id });
            if (n == 0) throw new ApiError(404, "Title not found.");
            return Results.NoContent();
        });

        // ---------- episodes ----------

        admin.MapPost("/content/{id:int}/episodes", async (int id, EpisodeRequest e, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            ValidateEpisode(e);
            var type = await db.ScalarAsync<string>(
                "SELECT content_type FROM content WHERE content_id = @id", new { id })
                ?? throw new ApiError(404, "Title not found.");
            if (type != "series") throw new ApiError(400, "Episodes can only be added to series.");

            var dup = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM episode WHERE content_id = @id AND season_no = @season AND episode_no = @episode)",
                new { id, season = e.SeasonNo, episode = e.EpisodeNo });
            if (dup) throw new ApiError(409, "This season/episode number already exists for this series.");

            var epId = await db.ScalarAsync<int>("""
                INSERT INTO episode (content_id, content_type, season_no, episode_no, title, duration_min)
                VALUES (@id, 'series', @season, @episode, @title, @duration)
                RETURNING episode_id
                """, new { id, season = e.SeasonNo, episode = e.EpisodeNo, title = Clean(e.Title), duration = e.DurationMin });
            return Results.Json(new { episodeId = epId }, statusCode: 201);
        });

        admin.MapDelete("/episodes/{episodeId:int}", async (int episodeId, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var n = await db.ExecuteAsync("DELETE FROM episode WHERE episode_id = @episodeId", new { episodeId });
            if (n == 0) throw new ApiError(404, "Episode not found.");
            return Results.NoContent();
        });

        // ---------- genres ----------

        admin.MapPost("/genres", async (NameRequest r, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var name = RequireName(r.Name, "Genre name");
            var dup = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM genre WHERE lower(name) = lower(@name))", new { name });
            if (dup) throw new ApiError(409, "A genre with this name already exists.");
            var g = await db.QueryOneAsync(
                "INSERT INTO genre (name) VALUES (@name) RETURNING genre_id AS id, name", new { name });
            return Results.Json(g, statusCode: 201);
        });

        admin.MapDelete("/genres/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var n = await db.ExecuteAsync("DELETE FROM genre WHERE genre_id = @id", new { id });
            if (n == 0) throw new ApiError(404, "Genre not found.");
            return Results.NoContent();
        });

        // ---------- platforms ----------

        admin.MapPost("/platforms", async (NameRequest r, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var name = RequireName(r.Name, "Platform name");
            var website = Clean(r.Website);
            if (website is { Length: > 255 }) throw new ApiError(400, "Website is too long.");
            var dup = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM platform WHERE lower(name) = lower(@name))", new { name });
            if (dup) throw new ApiError(409, "A platform with this name already exists.");
            var p = await db.QueryOneAsync(
                "INSERT INTO platform (name, website) VALUES (@name, @website) RETURNING platform_id AS id, name, website",
                new { name, website });
            return Results.Json(p, statusCode: 201);
        });

        admin.MapDelete("/platforms/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var inUse = await db.ScalarAsync<bool>(
                "SELECT EXISTS (SELECT 1 FROM content WHERE platform_id = @id)", new { id });
            if (inUse) throw new ApiError(409, "This platform is still used by one or more titles. Move or delete those titles first.");
            var n = await db.ExecuteAsync("DELETE FROM platform WHERE platform_id = @id", new { id });
            if (n == 0) throw new ApiError(404, "Platform not found.");
            return Results.NoContent();
        });

        // ---------- reviews (moderation) ----------

        admin.MapGet("/reviews", async (string? q, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var search = SearchText.From(q);
            return Results.Ok(await db.QueryAsync("""
                SELECT r.review_id, r.content_id, c.title, u.username, r.rating, r.review_text, r.created_at
                FROM review r
                JOIN content c ON c.content_id = r.content_id
                JOIN app_user u ON u.user_id = r.user_id
                WHERE cardinality(@tokens) = 0
                   OR NOT EXISTS (
                        SELECT 1 FROM unnest(@tokens) AS t(token)
                        WHERE strpos(regexp_replace(
                                  translate(lower(c.title), 'çğıöşüâäàáãåéèêëíìîïóòôõøúùûñý', 'cgiosuaaaaaaeeeeiiiiooooouuuuny'),
                                  '[^a-z0-9]', '', 'g'), t.token) = 0)
                ORDER BY r.created_at DESC
                LIMIT 200
                """, new { tokens = search.Tokens }));
        });

        admin.MapDelete("/reviews/{reviewId:int}", async (int reviewId, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var n = await db.ExecuteAsync("DELETE FROM review WHERE review_id = @reviewId", new { reviewId });
            if (n == 0) throw new ApiError(404, "Review not found.");
            return Results.NoContent();
        });

        // ---------- query log ----------

        admin.MapGet("/stats", async (HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            return Results.Ok(await db.QueryOneAsync("""
                SELECT (SELECT COUNT(*) FROM content WHERE content_type = 'movie')  AS movies,
                       (SELECT COUNT(*) FROM content WHERE content_type = 'series') AS series,
                       (SELECT COUNT(*) FROM episode)         AS episodes,
                       (SELECT COUNT(*) FROM genre)           AS genres,
                       (SELECT COUNT(*) FROM platform)        AS platforms,
                       (SELECT COUNT(*) FROM app_user)        AS users,
                       (SELECT COUNT(*) FROM review)          AS reviews,
                       (SELECT COUNT(*) FROM watchlist)       AS watchlist_entries,
                       (SELECT COUNT(*) FROM watched_episode) AS watched_episodes,
                       (SELECT COUNT(*) FROM query_log)       AS logged_queries,
                       (SELECT MAX(executed_at) FROM query_log) AS last_query_at
                """));
        });

        admin.MapGet("/logs", async (int? limit, HttpContext ctx, Db db) =>
        {
            Auth.RequireAdmin(ctx);
            var l = Math.Clamp(limit ?? 200, 1, 1000);
            return Results.Ok(await db.QueryAsync(
                "SELECT log_id, sql_text, executed_at FROM query_log ORDER BY log_id DESC LIMIT @limit",
                new { limit = l }));
        });
    }

    // ---------- validation helpers ----------

    private record ValidContent(string Title, string Type, int? Year, string? Description, int? Duration,
                                string? Poster, int PlatformId, int[] GenreIds);

    private static ValidContent ValidateContent(ContentRequest r, bool isNew)
    {
        var title = (r.Title ?? "").Trim();
        if (title.Length == 0 || title.Length > 200) throw new ApiError(400, "Title is required (max 200 characters).");
        var type = r.Type ?? "";
        if (isNew && type is not ("movie" or "series")) throw new ApiError(400, "Type must be 'movie' or 'series'.");
        if (r.ReleaseYear is < 1888 or > 2100) throw new ApiError(400, "Release year must be between 1888 and 2100.");
        if (r.DurationMin is <= 0) throw new ApiError(400, "Duration must be greater than 0.");
        var poster = Clean(r.PosterUrl);
        if (poster is { Length: > 500 }) throw new ApiError(400, "Poster URL is too long.");
        if (r.PlatformId is null) throw new ApiError(400, "Please choose a platform.");
        return new ValidContent(title, type, r.ReleaseYear, Clean(r.Description), r.DurationMin, poster,
                                r.PlatformId.Value, (r.GenreIds ?? Array.Empty<int>()).Distinct().ToArray());
    }

    private static void ValidateEpisode(EpisodeRequest e)
    {
        if (e.SeasonNo is null or <= 0 || e.EpisodeNo is null or <= 0)
            throw new ApiError(400, "Season and episode numbers must be greater than 0.");
        if (e.DurationMin is <= 0) throw new ApiError(400, "Duration must be greater than 0.");
        if (e.Title is { Length: > 200 }) throw new ApiError(400, "Episode title is too long.");
    }

    private static async Task EnsurePlatform(Db db, int platformId)
    {
        var ok = await db.ScalarAsync<bool>(
            "SELECT EXISTS (SELECT 1 FROM platform WHERE platform_id = @platformId)", new { platformId });
        if (!ok) throw new ApiError(400, "The selected platform does not exist.");
    }

    private static string RequireName(string? name, string label)
    {
        var n = (name ?? "").Trim();
        if (n.Length == 0 || n.Length > 50) throw new ApiError(400, $"{label} is required (max 50 characters).");
        return n;
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
}
