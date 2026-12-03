using System.Globalization;
using System.Text;

namespace Seenit.Api;

/// <summary>
/// Normalised title search.
/// "Ant-Man", "ant man", "antman" and "ANT MAN" all become "antman".
/// The search text is normalised here (C#); the title is normalised in SQL with the same rules:
///   regexp_replace(translate(lower(title), accents, plain), '[^a-z0-9]', '', 'g')
/// </summary>
public record SearchText(string[] Tokens, string Phrase)
{
    public static SearchText From(string? q)
    {
        if (string.IsNullOrWhiteSpace(q)) return new SearchText(Array.Empty<string>(), "");
        var tokens = q.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
                      .Select(Normalize)
                      .Where(t => t.Length > 0)
                      .Distinct()
                      .ToArray();
        return new SearchText(tokens, Normalize(q));
    }

    /// lower case, accents removed (é→e, ı→i, ş→s ...), everything except a-z and 0-9 removed.
    public static string Normalize(string s)
    {
        var decomposed = s.ToLowerInvariant().Replace('ı', 'i').Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9') sb.Append(ch);
            else if (ch == 'ø') sb.Append('o');
            else if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark) continue;
        }
        return sb.ToString();
    }
}
