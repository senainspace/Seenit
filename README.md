# Seenit

## Requirements

- PostgreSQL 14+
- .NET 8 SDK
- Node.js 20.19+ or 22.12+

If `psql` is not found, add PostgreSQL to the PATH of the terminal:

```powershell
$env:Path += ";C:\Program Files\PostgreSQL\17\bin"
```

## 1. Database

```powershell
createdb -U postgres -h localhost seenit
psql -U postgres -h localhost -d seenit -f db\schema.sql -f db\sample_data.sql -f db\tmdb_data.sql -f db\phase3_objects.sql
```

## 2. Configuration

```powershell
Copy-Item backend\Seenit.Api\appsettings.Development.example.json backend\Seenit.Api\appsettings.Development.json
notepad backend\Seenit.Api\appsettings.Development.json
```

Set your PostgreSQL password and a random `TokenSecret` (at least 32 characters).

## 3. API (http://localhost:5000)

```powershell
cd backend\Seenit.Api
dotnet run
```

## 4. Frontend (http://localhost:5173)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Demo accounts

Password for all accounts: `Seenit123!`

| Username | Role |
|----------|------|
| `admin` | Administrator |
| `sena`, `sude`, `melisa` | Member |
