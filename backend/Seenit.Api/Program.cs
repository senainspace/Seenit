using Npgsql;
using Seenit.Api;

var builder = WebApplication.CreateBuilder(args);
// Port 5000 by default (launchSettings.json); can be overridden with --urls for testing.
if (string.IsNullOrEmpty(builder.Configuration["urls"]))
    builder.WebHost.UseUrls("http://localhost:5000");

var connStr = builder.Configuration.GetConnectionString("Default");
if (string.IsNullOrWhiteSpace(connStr))
    throw new InvalidOperationException(
        "Missing ConnectionStrings:Default. Create backend/Seenit.Api/appsettings.Development.json (see README).");

builder.Services.AddSingleton(NpgsqlDataSource.Create(connStr));
builder.Services.AddSingleton<Db>();
builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.WithOrigins("http://localhost:5173").AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();
Auth.Configure(app.Configuration["Auth:TokenSecret"]);

app.UseCors();
app.UseMiddleware<ErrorMiddleware>();

// Replace PLACEHOLDER_HASH of the demo users with a real PBKDF2 hash of "Seenit123!".
try
{
    await Seed.ReplacePlaceholderHashesAsync(app.Services.GetRequiredService<Db>());
}
catch (Exception ex)
{
    Console.Error.WriteLine("Cannot connect to the database. Check the connection string in appsettings.Development.json.");
    Console.Error.WriteLine(ex.Message);
    return;
}

var api = app.MapGroup("/api");
PublicEndpoints.Map(api);
MemberEndpoints.Map(api);
AdminEndpoints.Map(api.MapGroup("/admin"));

app.Run();
