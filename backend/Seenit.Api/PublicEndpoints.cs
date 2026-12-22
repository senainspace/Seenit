using System.Text.RegularExpressions;

namespace Seenit.Api;

public record RegisterRequest(string? Username, string? Email, string? Password);
public record LoginRequest(string? Username, string? Password);

public static class PublicEndpoints
{
    private static readonly Regex EmailRegex = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

    public static void Map(RouteGroupBuilder api)
    {
        api.MapPost("/register", async (RegisterRequest r, Db db) =>
        {
            var username = (r.Username ?? "").Trim();
            var email = (r.Email ?? "").Trim();
            var password = r.Password ?? "";
            if (username.Length < 3 || username.Length > 50)
                throw new ApiError(400, "Username must be between 3 and 50 characters.");
            if (email.Length > 255 || !EmailRegex.IsMatch(email))
                throw new ApiError(400, "Please enter a valid email address.");
            if (password.Length < 6)
                throw new ApiError(400, "Password must be at least 6 characters.");

            var existing = await db.QueryOneAsync(
                "SELECT username, email FROM app_user WHERE lower(username) = lower(@username) OR lower(email) = lower(@email)",
                new { username, email });
            if (existing != null)
            {
                var sameName = string.Equals((string)existing["username"]!, username, StringComparison.OrdinalIgnoreCase);
                throw new ApiError(409, sameName ? "This username is already taken." : "This email is already registered.");
            }

            var user = await db.QueryOneAsync(
                "INSERT INTO app_user (username, email, password_hash, role) VALUES (@username, @email, @hash, 'member') RETURNING user_id, username, role",
                new { username, email, hash = Auth.HashPassword(password) });
            return Results.Json(user, statusCode: 201);
        });

        api.MapPost("/login", async (LoginRequest r, Db db) =>
        {
            var username = (r.Username ?? "").Trim();
            var password = r.Password ?? "";
            if (username.Length == 0 || password.Length == 0)
                throw new ApiError(400, "Please enter your username and password.");

            var u = await db.QueryOneAsync(
                "SELECT user_id, username, role, password_hash FROM app_user WHERE lower(username) = lower(@username)",
                new { username });
            if (u == null || !Auth.VerifyPassword(password, (string)u["passwordHash"]!))
                throw new ApiError(401, "Wrong username or password.");

            var userId = (int)u["userId"]!;
            var role = (string)u["role"]!;
            return Results.Ok(new
            {
                token = Auth.CreateToken(userId, role),
                user = new { userId, username = (string)u["username"]!, role }
            });
        });

        api.MapGet("/genres", async (Db db) =>
            await db.QueryAsync("SELECT genre_id AS id, name FROM genre ORDER BY name"));

        // Genre tiles for the home page: genres with >= 5 titles, each with a DIFFERENT poster.
        // "Most voted" = highest TMDB vote count (content.tmdb_votes); import order as tie-breaker.
        // Scarce genres are processed first so that every genre still finds an unused title.
        api.MapGet("/genres/featured", async (Db db) =>
        {
            var genres = await db.QueryAsync("""
                SELECT g.genre_id AS id, g.name, COUNT(cg.content_id) AS title_count
                FROM genre g
                JOIN content_genre cg ON cg.genre_id = g.genre_id
                GROUP BY g.genre_id, g.name
                HAVING COUNT(cg.content_id) >= 5
                ORDER BY COUNT(cg.content_id), g.name
                """);

            var used = new List<int>();
            foreach (var g in genres)
            {
                var pick = await db.QueryOneAsync("""
                    SELECT c.content_id, c.title, c.poster_url
                    FROM content c
                    JOIN content_genre cg ON cg.content_id = c.content_id
                    WHERE cg.genre_id = @genreId
                      AND c.poster_url IS NOT NULL
                      AND NOT (c.content_id = ANY(@used))
                    ORDER BY c.tmdb_votes DESC NULLS LAST, c.content_id
                    LIMIT 1
                    """, new { genreId = (int)g["id"]!, used = used.ToArray() });
                g["posterUrl"] = pick?["posterUrl"];
                g["posterTitle"] = pick?["title"];
                if (pick != null) used.Add((int)pick["contentId"]!);
            }

            return genres
                .OrderByDescending(g => Convert.ToInt64(g["titleCount"]))
                .ThenBy(g => (string)g["name"]!)
                .ToList();
        });

        api.MapGet("/platforms", async (Db db) =>
            await db.QueryAsync("""
                SELECT p.platform_id AS id, p.name, p.website,
                       (SELECT COUNT(*) FROM content c WHERE c.platform_id = p.platform_id) AS title_count
                FROM platform p
                ORDER BY p.name
                """));

        api.MapGet("/content", async (string? q, string? type, int? genre, int? year, int? platform,
                                      string? sort, int? page, Db db) =>
        {
            var search = SearchText.From(q);
            type = type is "movie" or "series" ? type : null;
            // tmdb (default) | votes | newest | title | rating (Seenit users); "year" kept as an alias of newest
            sort = sort switch
            {
                "votes" or "title" or "rating" => sort,
                "newest" or "year" => "newest",
                _ => "tmdb",
            };
            var p = Math.Max(page ?? 1, 1);
            const int pageSize = 60;

            // Title is normalised in SQL exactly like SearchText.Normalize does for the search text.
            // Every search word must appear in the normalised title (any order); results are ranked:
            // 0 exact title, 1 title starts with the search, 2 title contains the whole search, 3 only all words.
            var items = await db.QueryAsync("""
                SELECT c.content_id AS id, c.title, c.content_type AS type, c.release_year AS year,
                       c.poster_url, p.name AS platform, c.tmdb_rating, c.tmdb_votes,
                       COALESCE((SELECT array_agg(g.name ORDER BY g.name)
                                 FROM content_genre cg JOIN genre g ON g.genre_id = cg.genre_id
                                 WHERE cg.content_id = c.content_id), '{}') AS genres,
                       ROUND(AVG(r.rating), 1) AS avg_rating,
                       COUNT(r.review_id) AS review_count
                FROM (
                    SELECT content.*,
                           regexp_replace(
                               translate(lower(title), 'çğıöşüâäàáãåéèêëíìîïóòôõøúùûñý', 'cgiosuaaaaaaeeeeiiiiooooouuuuny'),
                               '[^a-z0-9]', '', 'g') AS norm_title
                    FROM content
                ) c
                JOIN platform p ON p.platform_id = c.platform_id
                LEFT JOIN review r ON r.content_id = c.content_id
                WHERE (cardinality(@tokens) = 0
                       OR NOT EXISTS (SELECT 1 FROM unnest(@tokens) AS t(token) WHERE strpos(c.norm_title, t.token) = 0))
                  AND (@type IS NULL OR c.content_type = @type)
                  AND (@genre IS NULL OR EXISTS (SELECT 1 FROM content_genre cg
                                                 WHERE cg.content_id = c.content_id AND cg.genre_id = @genre))
                  AND (@year IS NULL OR c.release_year = @year)
                  AND (@platform IS NULL OR c.platform_id = @platform)
                GROUP BY c.content_id, c.title, c.content_type, c.release_year, c.poster_url,
                         c.tmdb_rating, c.tmdb_votes, c.norm_title, p.name
                ORDER BY CASE WHEN @phrase = '' THEN 0
                              WHEN c.norm_title = @phrase THEN 0
                              WHEN left(c.norm_title, length(@phrase)) = @phrase THEN 1
                              WHEN strpos(c.norm_title, @phrase) > 0 THEN 2
                              ELSE 3 END,
                         CASE WHEN @sort = 'tmdb' THEN c.tmdb_rating END DESC NULLS LAST,
                         CASE WHEN @sort = 'votes' THEN c.tmdb_votes END DESC NULLS LAST,
                         CASE WHEN @sort = 'newest' THEN c.release_year END DESC NULLS LAST,
                         CASE WHEN @sort = 'rating' THEN AVG(r.rating) END DESC NULLS LAST,
                         CASE WHEN @sort IN ('tmdb', 'rating') THEN c.tmdb_votes END DESC NULLS LAST,
                         c.title
                LIMIT @limit OFFSET @offset
                """,
                new { tokens = search.Tokens, phrase = search.Phrase, type, genre, year, platform, sort,
                      limit = pageSize + 1, offset = (p - 1) * pageSize });

            var hasMore = items.Count > pageSize;
            if (hasMore) items.RemoveAt(pageSize);
            return Results.Ok(new { items, page = p, hasMore });
        });

        api.MapGet("/content/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            var user = Auth.GetUser(ctx);
            var uid = user?.UserId ?? 0; // 0 never matches a real user

            var c = await db.QueryOneAsync("""
                SELECT c.content_id AS id, c.title, c.content_type AS type, c.release_year AS year,
                       c.description, c.duration_min, c.poster_url, c.platform_id, c.tmdb_rating, c.tmdb_votes,
                       p.name AS platform, p.website AS platform_website,
                       (SELECT ROUND(AVG(r.rating), 1) FROM review r WHERE r.content_id = c.content_id) AS avg_rating,
                       v.review_count
                FROM content c
                JOIN platform p ON p.platform_id = c.platform_id
                JOIN v_content_rating v ON v.content_id = c.content_id
                WHERE c.content_id = @id
                """, new { id }) ?? throw new ApiError(404, "Title not found.");

            c["genres"] = await db.QueryAsync("""
                SELECT g.genre_id AS id, g.name
                FROM content_genre cg JOIN genre g ON g.genre_id = cg.genre_id
                WHERE cg.content_id = @id
                ORDER BY g.name
                """, new { id });

            c["reviews"] = await db.QueryAsync("""
                SELECT r.review_id, r.user_id, u.username, r.rating, r.review_text, r.watch_date, r.created_at
                FROM review r JOIN app_user u ON u.user_id = r.user_id
                WHERE r.content_id = @id
                ORDER BY r.created_at DESC
                LIMIT 3
                """, new { id });

            c["inWatchlist"] = false;
            c["myReview"] = null;
            if (user != null)
            {
                c["inWatchlist"] = await db.ScalarAsync<bool>(
                    "SELECT EXISTS (SELECT 1 FROM watchlist WHERE user_id = @uid AND content_id = @id)",
                    new { uid, id });
                c["myReview"] = await db.QueryOneAsync(
                    "SELECT review_id, rating, review_text, watch_date FROM review WHERE user_id = @uid AND content_id = @id",
                    new { uid, id });
            }

            if ((string)c["type"]! == "series")
            {
                var episodes = await db.QueryAsync("""
                    SELECT e.episode_id, e.season_no, e.episode_no, e.title, e.duration_min,
                           EXISTS (SELECT 1 FROM watched_episode w
                                   WHERE w.episode_id = e.episode_id AND w.user_id = @uid) AS watched
                    FROM episode e
                    WHERE e.content_id = @id
                    ORDER BY e.season_no, e.episode_no
                    """, new { id, uid });

                c["seasons"] = episodes
                    .GroupBy(e => (int)e["seasonNo"]!)
                    .Select(g => new { season = g.Key, episodes = g.ToList() })
                    .ToList();

                if (user != null)
                    c["progress"] = await MemberEndpoints.ProgressAsync(db, uid, id);
            }

            return Results.Ok(c);
        });
        api.MapGet("/content/{id:int}/reviews", async (int id, int? page, Db db) =>
        {
            await MemberEndpoints.EnsureContentExists(db, id);
            const int pageSize = 10;
            var p = Math.Max(page ?? 1, 1);
            var total = await db.ScalarAsync<long>("SELECT COUNT(*) FROM review WHERE content_id = @id", new { id });
            var items = await db.QueryAsync("""
                SELECT r.review_id, r.user_id, u.username, r.rating, r.review_text, r.watch_date, r.created_at
                FROM review r JOIN app_user u ON u.user_id = r.user_id
                WHERE r.content_id = @id
                ORDER BY r.created_at DESC, r.review_id DESC
                LIMIT @limit OFFSET @offset
                """, new { id, limit = pageSize, offset = (p - 1) * pageSize });
            return Results.Ok(new { items, page = p, pageSize, total,
                                    totalPages = Math.Max(1, (int)Math.Ceiling(total / (double)pageSize)) });
        });
    }
}
