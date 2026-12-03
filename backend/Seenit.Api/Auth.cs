using System.Security.Cryptography;
using System.Text;

namespace Seenit.Api;

public record AuthUser(int UserId, string Role);

public static class Auth
{
    private const int Iterations = 100_000;
    private static readonly TimeSpan TokenLifetime = TimeSpan.FromHours(12);
    private static byte[] _secret = Array.Empty<byte>();

    public static void Configure(string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret) || secret.Length < 16)
            throw new InvalidOperationException(
                "Auth:TokenSecret is missing or shorter than 16 characters. " +
                "Set it in backend/Seenit.Api/appsettings.Development.json (see appsettings.Development.example.json).");
        _secret = Encoding.UTF8.GetBytes(secret);
    }

    // ---------- passwords: PBKDF2-SHA256, stored as "iterations.salt.hash" (base64) ----------

    public static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, 32);
        return $"{Iterations}.{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
    }

    public static bool VerifyPassword(string password, string stored)
    {
        var parts = stored.Split('.');
        if (parts.Length != 3 || !int.TryParse(parts[0], out var iterations)) return false;
        try
        {
            var salt = Convert.FromBase64String(parts[1]);
            var expected = Convert.FromBase64String(parts[2]);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA256, expected.Length);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch (FormatException) { return false; }
    }

    // ---------- token: base64url("userId|role|expiryUnix") + "." + base64url(HMAC-SHA256) ----------

    public static string CreateToken(int userId, string role)
    {
        var expiry = DateTimeOffset.UtcNow.Add(TokenLifetime).ToUnixTimeSeconds();
        var payload = Encoding.UTF8.GetBytes($"{userId}|{role}|{expiry}");
        return $"{B64(payload)}.{B64(HMACSHA256.HashData(_secret, payload))}";
    }

    public static AuthUser? GetUser(HttpContext ctx)
    {
        var header = ctx.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return null;
        var parts = header[7..].Trim().Split('.');
        if (parts.Length != 2) return null;
        try
        {
            var payload = FromB64(parts[0]);
            var sig = FromB64(parts[1]);
            if (!CryptographicOperations.FixedTimeEquals(sig, HMACSHA256.HashData(_secret, payload))) return null;
            var fields = Encoding.UTF8.GetString(payload).Split('|');
            if (fields.Length != 3) return null;
            if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > long.Parse(fields[2])) return null;
            return new AuthUser(int.Parse(fields[0]), fields[1]);
        }
        catch { return null; }
    }

    public static AuthUser RequireUser(HttpContext ctx)
        => GetUser(ctx) ?? throw new ApiError(401, "Please log in first.");

    public static AuthUser RequireAdmin(HttpContext ctx)
    {
        var user = RequireUser(ctx);
        if (user.Role != "admin") throw new ApiError(403, "Only administrators can do this.");
        return user;
    }

    private static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] FromB64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }
}
