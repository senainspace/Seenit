using System.Reflection;
using System.Text;
using Npgsql;
using NpgsqlTypes;

namespace Seenit.Api;

/// <summary>
/// The ONLY place in the application that talks to PostgreSQL.
/// Every SQL statement executed through this class is written to the query_log table
/// (SQL text with @placeholders + timestamp). Parameter VALUES are never logged.
/// </summary>
public sealed class Db
{
    private readonly NpgsqlDataSource _ds;

    public Db(NpgsqlDataSource ds) => _ds = ds;

    // ---------- public API (single statement, own connection) ----------

    public async Task<List<Dictionary<string, object?>>> QueryAsync(string sql, object? args = null)
    {
        await using var s = await OpenAsync();
        return await s.QueryAsync(sql, args);
    }

    public async Task<Dictionary<string, object?>?> QueryOneAsync(string sql, object? args = null)
    {
        await using var s = await OpenAsync();
        return await s.QueryOneAsync(sql, args);
    }

    public async Task<T?> ScalarAsync<T>(string sql, object? args = null)
    {
        await using var s = await OpenAsync();
        return await s.ScalarAsync<T>(sql, args);
    }

    public async Task<int> ExecuteAsync(string sql, object? args = null)
    {
        await using var s = await OpenAsync();
        return await s.ExecuteAsync(sql, args);
    }

    /// <summary>Runs several statements in one transaction. Each statement (and BEGIN/COMMIT/ROLLBACK) is logged.</summary>
    public async Task<T> TransactionAsync<T>(Func<Session, Task<T>> work)
    {
        var conn = await _ds.OpenConnectionAsync();
        await LogAsync("BEGIN");
        var tx = await conn.BeginTransactionAsync();
        await using var s = new Session(this, conn, tx);
        try
        {
            var result = await work(s);
            await LogAsync("COMMIT");
            await tx.CommitAsync();
            return result;
        }
        catch
        {
            await LogAsync("ROLLBACK");
            await tx.RollbackAsync();
            throw;
        }
    }

    private async Task<Session> OpenAsync() => new Session(this, await _ds.OpenConnectionAsync(), null);

    // ---------- query log (private, NOT logged itself -> no infinite loop) ----------

    private async Task LogAsync(string sql)
    {
        try
        {
            await using var conn = await _ds.OpenConnectionAsync();
            await using var cmd = new NpgsqlCommand(
                "INSERT INTO query_log (sql_text, executed_at) VALUES (@sql, now())", conn);
            cmd.Parameters.AddWithValue("sql", sql);
            await cmd.ExecuteNonQueryAsync();
        }
        catch (Exception ex)
        {
            // Logging must never break the request.
            Console.Error.WriteLine($"[query_log] insert failed: {ex.Message}");
        }
    }

    // ---------- session: one connection (+ optional transaction) ----------

    public sealed class Session : IAsyncDisposable
    {
        private readonly Db _db;
        private readonly NpgsqlConnection _conn;
        private readonly NpgsqlTransaction? _tx;

        internal Session(Db db, NpgsqlConnection conn, NpgsqlTransaction? tx)
        {
            _db = db; _conn = conn; _tx = tx;
        }

        public async Task<List<Dictionary<string, object?>>> QueryAsync(string sql, object? args = null)
        {
            await using var cmd = await CommandAsync(sql, args);
            await using var reader = await cmd.ExecuteReaderAsync();
            var rows = new List<Dictionary<string, object?>>();
            while (await reader.ReadAsync())
            {
                var row = new Dictionary<string, object?>(reader.FieldCount);
                for (var i = 0; i < reader.FieldCount; i++)
                    row[ToCamel(reader.GetName(i))] = reader.IsDBNull(i) ? null : reader.GetValue(i);
                rows.Add(row);
            }
            return rows;
        }

        public async Task<Dictionary<string, object?>?> QueryOneAsync(string sql, object? args = null)
            => (await QueryAsync(sql, args)).FirstOrDefault();

        public async Task<T?> ScalarAsync<T>(string sql, object? args = null)
        {
            await using var cmd = await CommandAsync(sql, args);
            var v = await cmd.ExecuteScalarAsync();
            if (v is null || v is DBNull) return default;
            return (T)Convert.ChangeType(v, Nullable.GetUnderlyingType(typeof(T)) ?? typeof(T));
        }

        public async Task<int> ExecuteAsync(string sql, object? args = null)
        {
            await using var cmd = await CommandAsync(sql, args);
            return await cmd.ExecuteNonQueryAsync();
        }

        private async Task<NpgsqlCommand> CommandAsync(string sql, object? args)
        {
            await _db.LogAsync(sql); // log SQL text only, never the values
            var cmd = new NpgsqlCommand(sql, _conn, _tx);
            if (args != null)
            {
                foreach (var p in args.GetType().GetProperties(BindingFlags.Public | BindingFlags.Instance))
                {
                    var value = p.GetValue(args);
                    var param = new NpgsqlParameter(p.Name, value ?? DBNull.Value);
                    var type = DbTypeFor(p.PropertyType);
                    if (type.HasValue) param.NpgsqlDbType = type.Value;
                    cmd.Parameters.Add(param);
                }
            }
            return cmd;
        }

        public async ValueTask DisposeAsync()
        {
            if (_tx != null) await _tx.DisposeAsync();
            await _conn.DisposeAsync();
        }
    }

    // Typed parameters so that NULL values still have a known PostgreSQL type.
    private static NpgsqlDbType? DbTypeFor(Type t)
    {
        t = Nullable.GetUnderlyingType(t) ?? t;
        if (t == typeof(int)) return NpgsqlDbType.Integer;
        if (t == typeof(long)) return NpgsqlDbType.Bigint;
        if (t == typeof(short)) return NpgsqlDbType.Smallint;
        if (t == typeof(string)) return NpgsqlDbType.Text;
        if (t == typeof(bool)) return NpgsqlDbType.Boolean;
        if (t == typeof(DateOnly)) return NpgsqlDbType.Date;
        if (t == typeof(int[])) return NpgsqlDbType.Array | NpgsqlDbType.Integer;
        if (t == typeof(string[])) return NpgsqlDbType.Array | NpgsqlDbType.Text;
        return null;
    }

    private static string ToCamel(string name)
    {
        var sb = new StringBuilder(name.Length);
        var upper = false;
        foreach (var ch in name)
        {
            if (ch == '_') { upper = true; continue; }
            sb.Append(upper ? char.ToUpperInvariant(ch) : ch);
            upper = false;
        }
        return sb.ToString();
    }
}
