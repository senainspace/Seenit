using Npgsql;

namespace Seenit.Api;

/// <summary>Thrown by endpoints for expected user errors (400/401/403/404/409).</summary>
public class ApiError : Exception
{
    public int Status { get; }
    public ApiError(int status, string message) : base(message) => Status = status;
}

/// <summary>Turns every exception into a friendly JSON {"error": "..."}; never leaks SQL errors or stack traces.</summary>
public class ErrorMiddleware
{
    private readonly RequestDelegate _next;
    public ErrorMiddleware(RequestDelegate next) => _next = next;

    public async Task InvokeAsync(HttpContext ctx)
    {
        try
        {
            await _next(ctx);
        }
        catch (ApiError e)
        {
            await Write(ctx, e.Status, e.Message);
        }
        catch (PostgresException e)
        {
            var (status, message) = Map(e);
            Console.Error.WriteLine($"[db] {e.SqlState} {e.ConstraintName}: {e.MessageText}");
            await Write(ctx, status, message);
        }
        catch (BadHttpRequestException e)
        {
            Console.Error.WriteLine($"[request] {e.Message}");
            await Write(ctx, 400, "Invalid request. Please check the values you entered.");
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"[error] {e}");
            await Write(ctx, 500, "Something went wrong on the server. Please try again.");
        }
    }

    private static Task Write(HttpContext ctx, int status, string message)
    {
        if (ctx.Response.HasStarted) return Task.CompletedTask;
        ctx.Response.Clear();
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }

    private static (int, string) Map(PostgresException e) => e.SqlState switch
    {
        // 23505 unique_violation
        "23505" => (409, e.ConstraintName switch
        {
            "app_user_username_key" => "This username is already taken.",
            "app_user_email_key" => "This email is already registered.",
            "review_user_id_content_id_key" => "You already reviewed this title, please edit it.",
            "watchlist_pkey" => "This title is already in your watchlist.",
            "watched_episode_pkey" => "This episode is already marked as watched.",
            "genre_name_key" => "A genre with this name already exists.",
            "platform_name_key" => "A platform with this name already exists.",
            "episode_content_id_season_no_episode_no_key" => "This season/episode number already exists for this series.",
            "content_genre_pkey" => "This genre is already assigned to the title.",
            _ => "This record already exists."
        }),
        // 23503 foreign_key_violation
        "23503" => e.MessageText.Contains("still referenced")
            ? (409, e.ConstraintName == "content_platform_id_fkey"
                ? "This platform is still used by one or more titles. Move or delete those titles first."
                : "This record is still in use and cannot be deleted.")
            : (400, e.ConstraintName == "episode_content_id_content_type_fkey"
                ? "Episodes can only be added to series."
                : "A referenced record does not exist."),
        // 23514 check_violation
        "23514" => (400, e.ConstraintName switch
        {
            "review_rating_check" => "Rating must be between 1 and 5.",
            "review_watch_date_check" => "Watch date cannot be in the future.",
            "watched_episode_watched_date_check" => "Watched date cannot be in the future.",
            "content_duration_min_check" or "episode_duration_min_check" => "Duration must be greater than 0.",
            "episode_season_no_check" or "episode_episode_no_check" => "Season and episode numbers must be greater than 0.",
            "content_release_year_check" => "Release year must be 1888 or later.",
            "content_content_type_check" => "Type must be 'movie' or 'series'.",
            "app_user_role_check" => "Role must be 'member' or 'admin'.",
            // triggers and procedures raise without a constraint name: show their own message
            null or "" => e.MessageText + ".",
            _ => "Some values are not allowed."
        }),
        "23502" => (400, "A required field is missing."),
        "22001" => (400, "One of the texts is too long."),
        "22P02" or "22007" or "22008" or "22003" => (400, "One of the values has an invalid format."),
        _ => (500, "A database error occurred. Please try again.")
    };
}
