# Seenit – movie & TV series tracker

Seenit is a Letterboxd-style web app for **movies and TV series**. Users search titles, read details and reviews, rate and review them (1–5), keep a watchlist and, for series, mark episodes as watched to see their progress ("8 / 20 episodes") and the next episode. Administrators manage the catalogue (titles, episodes, genres, platforms), delete inappropriate reviews and view the **SQL query log**.

| Layer    | Technology |
|----------|------------|
| Database | PostgreSQL 14+ (tested on 17) |
| Backend  | ASP.NET Core Web API, .NET 8 minimal APIs, **Npgsql with hand-written parameterised SQL** (no Entity Framework / ORM) |
| Frontend | React 19 + Vite, plain JavaScript, `react-router-dom`, one CSS file |
| Import   | Python 3 script (standard library only) that pulls data from the TMDB API |

---

## 1. Prerequisites

| Tool | Check | Download |
|------|-------|----------|
| PostgreSQL 14+ | `psql --version` | https://www.postgresql.org/download/windows/ |
| .NET 8 SDK | `dotnet --version` (8.x) | https://dotnet.microsoft.com/download/dotnet/8.0 |
| Node.js 18+ | `node --version` | https://nodejs.org |
| Python 3 | `python --version` | https://www.python.org/downloads/ (only needed for the TMDB import) |

All commands below are for **PowerShell**, run from the project root (`Seenit\`).

If `psql` is not found, add PostgreSQL to the PATH of the current terminal (adjust the version number):

```powershell
$env:Path += ";C:\Program Files\PostgreSQL\17\bin"
```

## 2. Create the database

```powershell
createdb -U postgres -h localhost seenit
psql -U postgres -h localhost -d seenit -f db\schema.sql -f db\sample_data.sql
psql -U postgres -h localhost -d seenit -c "SELECT count(*) FROM content;"
```

`schema.sql` starts with `DROP TABLE ... CASCADE`, so running it again **resets everything**.

**Existing database from an earlier version?** The columns `content.tmdb_rating` and `content.tmdb_votes` were added later. Add them without losing data:

```powershell
psql -U postgres -h localhost -d seenit -f db\migrations\001_tmdb_rating.sql
```
(`tmdb_data.sql` also adds them automatically if they are missing.)

## 3. (Optional) Import real data from TMDB

1. Get a key: log in at https://www.themoviedb.org → **Settings → API → Request an API Key → Developer**, then fill in the form. Either the *API Key (v3)* or the *API Read Access Token (v4)* works.
2. Put the key in an environment variable. Never commit it or write it into a file:

   ```powershell
   $env:TMDB_API_KEY = "<your key>"
   python tools\tmdb_import.py
   ```

   The script downloads the 300 most voted movies and the 150 most voted series (TMDB `/discover`, seasons 1–2, up to 15 episodes per season), with their genres, posters, streaming platform (region TR, fallback US, otherwise "Other") and **TMDB score + vote count**. It writes `db\tmdb_data.sql`, which also contains a demo community:
   - 40 demo reviewers (`movie_buff_21`, `nora.watches`, …, all `@seenit.local`, password `Seenit123!`, set by the API on startup),
   - 10–14 reviews per title, each from a different user; the star rating follows the TMDB score (score / 2, ±1) and the text is picked from sentences written for that star rating; dates are in the last two years,
   - a watchlist and watched episodes for `sena`, `sude` and `melisa`.
   The random choices use a fixed seed, so running it again produces the same data.
3. Load it **after** `schema.sql` and `sample_data.sql`. It replaces the sample catalogue and keeps the users:

   ```powershell
   psql -U postgres -h localhost -d seenit -f db\tmdb_data.sql
   psql -U postgres -h localhost -d seenit -f tools\check_demo_data.sql
   ```
   Then **restart the API** so the new demo users get their password hash. `tools\check_demo_data.sql` checks the demo data (every "problems" column should be 0).

The running app never calls TMDB. All data is read from PostgreSQL.

## 4. Run the API (http://localhost:5000)

Create `backend\Seenit.Api\appsettings.Development.json` with your PostgreSQL password and a token secret (any random text, 32+ characters). Start from the example file; the real file is git-ignored, so secrets never reach GitHub:

```powershell
Copy-Item backend\Seenit.Api\appsettings.Development.example.json backend\Seenit.Api\appsettings.Development.json
notepad backend\Seenit.Api\appsettings.Development.json
```

Then start it:

```powershell
cd backend\Seenit.Api
dotnet run
```

On startup the API replaces every `PLACEHOLDER_HASH` in `app_user` with a real PBKDF2 hash of `Seenit123!`, so the demo accounts can log in.

## 5. Run the frontend (http://localhost:5173)

In a **second** terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the API on port 5000.

## 6. Demo accounts

| Username | Password | Role |
|----------|----------|------|
| `admin`  | `Seenit123!` | Administrator |
| `sena`   | `Seenit123!` | Member |
| `sude`   | `Seenit123!` | Member |
| `melisa` | `Seenit123!` | Member |

After the TMDB import there are also 40 demo reviewers (e.g. `movie_buff_21`, `nora.watches`, `cinephile_ali`), all with the password `Seenit123!`.
Anyone can also register a new member account on `/register`.

## 7. SQL query log (where to find it)

**Every SQL statement the application executes is stored in the table `query_log(log_id, sql_text, executed_at)`.**

- All database access goes through one class, `backend/Seenit.Api/Db.cs`. Endpoints never create their own `NpgsqlCommand`. The `Db` methods (`QueryAsync`, `QueryOneAsync`, `ScalarAsync`, `ExecuteAsync`, `TransactionAsync`) log every statement before running it.
- The log stores the **SQL text with placeholders** (`@id`, `@hash`, ...) and the execution timestamp (`now()`). It never stores parameter values, so passwords and personal data stay out of the log.
- Each statement of a transaction is logged separately, together with `BEGIN` / `COMMIT` / `ROLLBACK`.
- The insert into `query_log` is done by a separate **private method `Db.LogAsync`, which is not logged itself** (otherwise every log insert would create another log insert, forever). If writing the log fails, the error is only written to the console and the request continues.

Ways to view it:
- In the app: log in as `admin` → **Admin → Query Log** (newest first, refresh button).
- API: `GET /api/admin/logs?limit=200` (admin token required).
- SQL: `SELECT * FROM query_log ORDER BY log_id DESC;` in psql or pgAdmin.

## 8. Project structure

```
Seenit/
  README.md
  db/
    schema.sql              tables, constraints, indexes
    sample_data.sql         small demo catalogue + demo users
    tmdb_data.sql           generated by tools/tmdb_import.py (optional)
    migrations/001_tmdb_rating.sql   adds the TMDB score columns to an existing database
  tools/
    tmdb_import.py          one-off TMDB import (standard library only, 7 parallel threads)
    check_demo_data.sql     checks the generated demo data
  backend/Seenit.Api/
    Program.cs              startup: config, CORS, error middleware, seeding, routes
    Db.cs                   the ONLY data-access class + query logging
    Auth.cs                 PBKDF2 password hashing, HMAC-signed token, GetUser/RequireUser/RequireAdmin
    Errors.cs               ApiError + middleware mapping PostgresException to 400/409 JSON
    Seed.cs                 replaces PLACEHOLDER_HASH with real hashes
    Search.cs               normalises the search text (see "Search" below)
    PublicEndpoints.cs      register, login, genres, platforms, content search & details
    MemberEndpoints.cs      reviews, watchlist, episode tracking, progress, profile
    AdminEndpoints.cs       catalogue management, review moderation, query log
    appsettings.json        logging settings (no secrets)
    appsettings.Development.json   connection string + token secret (git-ignored, create it from the .example file)
  frontend/
    vite.config.js          dev server on 5173, proxy /api -> 5000
    src/api.js              fetch helper (adds token, parses {error})
    src/auth.jsx            login state (token in localStorage)
    src/theme.css           colours (CSS variables) and all styles
    src/components/         navbar, footer, logo, date picker, shared UI pieces
    src/pages/              Home, TitlePages, AuthPages, ProfilePages, Admin
```

## 9. API overview (all JSON, under `/api`)

| Access | Endpoints |
|--------|-----------|
| Public | `POST /register`, `POST /login`, `GET /genres`, `GET /genres/featured`, `GET /platforms`, `GET /content?q=&type=&genre=&year=&platform=&sort=&page=`, `GET /content/{id}` (with the 3 latest reviews), `GET /content/{id}/reviews?page=` (10 per page) |
| Member | `POST/PUT/DELETE /content/{id}/review`, `POST/DELETE /episodes/{id}/watched`, `POST /content/{id}/watched-all?season=`, `GET /series/{id}/progress`, `GET /watchlist`, `POST/DELETE /watchlist/{id}`, `GET /profile` |
| Admin  | `POST /admin/content`, `PUT/DELETE /admin/content/{id}`, `POST /admin/content/{id}/episodes`, `DELETE /admin/episodes/{id}`, `POST /admin/genres`, `DELETE /admin/genres/{id}`, `POST /admin/platforms`, `DELETE /admin/platforms/{id}`, `GET /admin/reviews?q=`, `DELETE /admin/reviews/{id}`, `GET /admin/stats`, `GET /admin/logs?limit=` |

Errors are returned as `{ "error": "message" }` with status 400 / 401 / 403 / 404 / 409, never as a raw SQL error. Login returns a token that is sent as `Authorization: Bearer <token>`. The token is an HMAC-SHA256 signature over `userId|role|expiry`, valid for 12 hours; its secret (`Auth:TokenSecret`) lives in the git-ignored `appsettings.Development.json`, never in the frontend or the repository.

### Pages (frontend routes)

| Area | Routes |
|------|--------|
| Search | `/` (genre tiles, poster rows, filters, results) |
| Title | `/title/:id` (overview), `/title/:id/reviews` (all reviews, paged), `/title/:id/review` (write / edit / delete your review), `/title/:id/episodes` (series only: watched checkboxes, progress, next up) |
| Account | `/login`, `/register` |
| Profile | `/profile` (overview), `/profile/reviews`, `/profile/watchlist`, `/profile/progress` |
| Admin | `/admin` (statistics), `/admin/titles`, `/admin/genres`, `/admin/platforms`, `/admin/reviews`, `/admin/logs` (Query Log) |

Guests who open `/title/:id/review` or `/title/:id/episodes` are sent to the login page and come back after logging in.

### Scores and sorting

Every title shows two scores: **TMDB** (`content.tmdb_rating`, 0–10, with `tmdb_votes`) and **Seenit** (`AVG(review.rating)`, 1–5, calculated, never stored, with the number of reviews).
The list can be sorted by *TMDB score (high to low)* (default), *Most voted*, *Newest*, *Title A–Z* and *Seenit rating (users)*.

### Search

The title search ignores case, spaces, punctuation, word order and simple accents: `ant man`, `antman`, `Ant-Man`, `ANT MAN` and `man ant` all find *Ant-Man*.

- The search text is normalised in C# (`Search.cs`): lower case, accents removed, everything except `a-z0-9` removed, and split into words.
- The title is normalised in SQL with the same rules: `regexp_replace(translate(lower(title), 'çğıöşü…', 'cgiosu…'), '[^a-z0-9]', '', 'g')`.
- Every word must appear in the normalised title (`NOT EXISTS (SELECT 1 FROM unnest(@tokens) … WHERE strpos(norm_title, token) = 0)`).
- Results are ranked: exact title, then titles that start with the search, then titles that contain it.
- The words are passed as a `text[]` parameter (`@tokens`), so the query is still fully parameterised and logged.

## 10. Where each course constraint is enforced

| # | Constraint | Database (`schema.sql`) | API |
|---|-----------|--------------------------|-----|
| C1 | Unique username / email | `UNIQUE` on `app_user.username`, `app_user.email` | `/register` checks first → 409 "already taken / registered" |
| C2 | Role is member / admin | `CHECK (role IN ('member','admin'))` | register always creates `member` |
| C3 | Content type movie / series | `CHECK (content_type IN ...)` | admin validation → 400 |
| C4 | Episodes only for series | composite FK `(content_id, content_type)` + `CHECK (content_type = 'series')` on `episode` | admin endpoints → 400 "Episodes can only be added to series." |
| C5 | Season/episode unique and > 0 | `UNIQUE (content_id, season_no, episode_no)`, `CHECK (> 0)` | validation → 400, duplicate → 409 |
| C6 | Duration > 0 | `CHECK (duration_min > 0)` | validation → 400 |
| C7 | Rating 1–5 | `CHECK (rating BETWEEN 1 AND 5)` | validation → 400 "Rating must be between 1 and 5." |
| C8 | One review per user per title | `UNIQUE (user_id, content_id)` | → 409 "You already reviewed this title, please edit it." |
| C9 | Watch date not in the future | `CHECK (watch_date <= CURRENT_DATE)` | validation → 400 "Watch date cannot be in the future." |
| C10 | No duplicate watchlist / watched rows | composite `PRIMARY KEY`s | → 409 friendly message |
| C11 | Unique genre / platform names | `UNIQUE (name)` | → 409 friendly message |
| C12 | Cascade delete | `ON DELETE CASCADE` on FKs to content / episode / app_user; `content.platform_id` restricts | platform in use → 409 friendly message |
| C13 | Only admins change the catalogue | – | every `/api/admin/*` endpoint calls `Auth.RequireAdmin` → 401 / 403 |

Calculated values are never stored: the average rating is `AVG(rating)` and series progress is counted from `watched_episode` and `episode`.

All SQL is parameterised (`@name` placeholders). No SQL is built by concatenating user input. Passwords are hashed with PBKDF2-SHA256 (100 000 iterations, random 16-byte salt) and stored as `iterations.salt.hash`.

---

*This product uses the TMDB API but is not endorsed or certified by TMDB.*
