namespace Seenit.Api;

public static class Seed
{
    public const string DemoPassword = "Seenit123!";

    public static async Task ReplacePlaceholderHashesAsync(Db db)
    {
        var users = await db.QueryAsync(
            "SELECT user_id FROM app_user WHERE password_hash = @placeholder",
            new { placeholder = "PLACEHOLDER_HASH" });

        foreach (var u in users)
        {
            await db.ExecuteAsync(
                "UPDATE app_user SET password_hash = @hash WHERE user_id = @id",
                new { hash = Auth.HashPassword(DemoPassword), id = (int)u["userId"]! });
        }

        if (users.Count > 0)
            Console.WriteLine($"Seeded real password hashes for {users.Count} demo user(s).");
    }
}
