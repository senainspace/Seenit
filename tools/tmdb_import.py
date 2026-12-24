"""
Seenit - one-off TMDB import (Python 3, standard library only).

Reads the TMDB key from the environment variable TMDB_API_KEY
(v3 API key, or a v4 read access token starting with "eyJ"), downloads
the 7000 most voted movies (/discover/movie, sort_by=vote_count.desc) and the
3000 most voted TV series (/discover/tv, vote_count.gte=10), seasons 1-2 with
at most 15 episodes per season, and writes db/tmdb_data.sql.
Titles are unique and titles without a poster are skipped.

Requests run in parallel (ThreadPoolExecutor, 7 workers); HTTP 429 is
retried after the Retry-After delay. The key is never printed or written anywhere.

Usage (PowerShell, from the project root):
    python tools\\tmdb_import.py
Then load:
    psql -U postgres -h localhost -d seenit -f db\\tmdb_data.sql
"""

import json
import os
import random
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

API = "https://api.themoviedb.org/3"
IMG = "https://image.tmdb.org/t/p/w342"

MAX_MOVIES = 7000
MOVIE_PAGES = list(range(1, 351))      # /discover/movie pages 1-350 (20 per page -> 7000)
MOVIE_EXTRA_PAGES = list(range(351, 401))      # only used if skipped titles (duplicate / no poster) leave us short
MOVIE_QUERY = {"sort_by": "vote_count.desc"}
MAX_SERIES = 3000
TV_PAGES = list(range(1, 161))          # /discover/tv pages 1-160 (3200 candidates, cut at 3000)
TV_EXTRA_PAGES = list(range(161, 221))          # only used if skipped titles leave us short
TV_QUERY = {"sort_by": "vote_count.desc", "vote_count.gte": 10}
SEASONS = [1, 2]
MAX_EPISODES = 15
DEFAULT_EP_RUNTIME = 45
WORKERS = 7                           # 6-8 parallel threads
DEMO_USERS = ["sena", "sude", "melisa"]

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "db", "tmdb_data.sql")

KEY = os.environ.get("TMDB_API_KEY", "").strip()

_print_lock = threading.Lock()


def log(msg):
    with _print_lock:
        print(msg, flush=True)


class FatalError(Exception):
    pass


def get(path, **params):
    """GET a TMDB endpoint. Thread-safe. Retries on 429 (Retry-After), 5xx and network errors."""
    params.setdefault("language", "en-US")
    headers = {"Accept": "application/json"}
    if KEY.startswith("eyJ"):
        headers["Authorization"] = "Bearer " + KEY
    else:
        params["api_key"] = KEY
    url = API + path + "?" + urllib.parse.urlencode(params)

    for attempt in range(8):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            time.sleep(0.02)
            return data
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = float(e.headers.get("Retry-After") or 0) or (1 + attempt)
                time.sleep(wait)
                continue
            if e.code == 401:
                raise FatalError("TMDB rejected the key (HTTP 401). Check the TMDB_API_KEY environment variable.")
            if e.code == 404:
                return None
            if e.code >= 500:
                time.sleep(1 + attempt)
                continue
            raise FatalError(f"TMDB returned HTTP {e.code} for {path}")
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            time.sleep(1 + attempt)
    log(f"  ! giving up on {path} after repeated errors")
    return None


def pmap(fn, items):
    """Run fn over items with WORKERS threads; results keep the input order."""
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        return list(pool.map(fn, items))


def q(value):
    """SQL literal: NULL or a single-quoted string with '' escaping."""
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    s = str(value).replace("\x00", "").replace("'", "''")
    return "'" + s + "'"


def year_of(d):
    try:
        y = int((d or "")[:4])
        return y if y >= 1888 else None
    except ValueError:
        return None


def positive(n):
    return n if isinstance(n, int) and n > 0 else None


def rating_of(v):
    """TMDB vote_average (0-10) rounded to one decimal, or None."""
    try:
        v = round(float(v), 1)
        return v if 0 <= v <= 10 else None
    except (TypeError, ValueError):
        return None


def votes_of(v):
    return v if isinstance(v, int) and v >= 0 else None


def provider(details):
    wp = (details.get("watch/providers") or {}).get("results") or {}
    for region in ("TR", "US"):
        flat = (wp.get(region) or {}).get("flatrate") or []
        if flat:
            return flat[0]["provider_name"][:50]
    return "Other"


def page_ids(endpoint, pages, query):
    """IDs from list pages, in page order. Titles without a poster are skipped already here."""
    results = pmap(lambda p: get(endpoint, page=p, **query), pages)
    return [[r["id"] for r in (res or {}).get("results", []) if r.get("poster_path")] for res in results]


def unique(ids):
    seen, out = set(), []
    for i in ids:
        if i not in seen:
            seen.add(i)
            out.append(i)
    return out


# ---------- per-title workers (run in threads) ----------

_progress = {"movies": 0, "series": 0}


def fetch_movie(tmdb_id):
    d = get(f"/movie/{tmdb_id}", append_to_response="watch/providers")
    with _print_lock:
        _progress["movies"] += 1
        if _progress["movies"] % 50 == 0:
            print(f"  movies fetched: {_progress['movies']}", flush=True)
    if not d:
        return None
    title = (d.get("title") or "").strip()[:200]
    if not title or not d.get("poster_path"):
        return None
    return {
        "title": title,
        "year": year_of(d.get("release_date")),
        "overview": d.get("overview") or None,
        "runtime": positive(d.get("runtime")),
        "poster": IMG + d["poster_path"] if d.get("poster_path") else None,
        "genres": [g["name"][:50] for g in d.get("genres", [])],
        "platform": provider(d),
        "released": d.get("release_date") or None,
        "vote_average": rating_of(d.get("vote_average")),
        "vote_count": votes_of(d.get("vote_count")),
    }


def fetch_series(tmdb_id):
    d = get(f"/tv/{tmdb_id}", append_to_response="watch/providers")
    if not d:
        return None
    title = (d.get("name") or "").strip()[:200]
    if not title or not d.get("poster_path"):
        return None
    episodes = []
    for s in SEASONS:
        if s > (d.get("number_of_seasons") or 0):
            break
        season = get(f"/tv/{tmdb_id}/season/{s}")
        if not season:
            continue
        for ep in season.get("episodes", [])[:MAX_EPISODES]:
            if not positive(ep.get("episode_number")):
                continue
            episodes.append({
                "season": s,
                "episode": ep["episode_number"],
                "title": (ep.get("name") or "")[:200] or None,
                "runtime": positive(ep.get("runtime")) or DEFAULT_EP_RUNTIME,
            })
    with _print_lock:
        _progress["series"] += 1
        if _progress["series"] % 25 == 0:
            print(f"  series fetched: {_progress['series']}", flush=True)
    if not episodes:
        return None
    return {
        "title": title,
        "year": year_of(d.get("first_air_date")),
        "overview": d.get("overview") or None,
        "poster": IMG + d["poster_path"] if d.get("poster_path") else None,
        "genres": [g["name"][:50] for g in d.get("genres", [])],
        "platform": provider(d),
        "episodes": episodes,
        "released": d.get("first_air_date") or None,
        "vote_average": rating_of(d.get("vote_average")),
        "vote_count": votes_of(d.get("vote_count")),
    }


def collect(candidates, worker, limit, seen_titles, skipped):
    """Fetch candidates in parallel batches until `limit` valid items are collected (order kept).
    Titles are unique across movies AND series (case-insensitive); items without a poster are skipped."""
    out = []
    pos = 0
    while len(out) < limit and pos < len(candidates):
        batch = candidates[pos:pos + max(limit - len(out), WORKERS) + 10]
        pos += len(batch)
        for item in pmap(worker, batch):
            if len(out) >= limit:
                break
            if not item:
                skipped["invalid"] += 1
                continue
            key = item["title"].casefold()
            if key in seen_titles:
                skipped["duplicate"] += 1
                continue
            seen_titles.add(key)
            out.append(item)
    return out


def gather(endpoint, pages, extra_pages, query, worker, limit, seen_titles, skipped):
    ids = unique(i for page in page_ids(endpoint, pages, query) for i in page)
    items = collect(ids, worker, limit, seen_titles, skipped)
    if len(items) < limit:
        log(f"  only {len(items)} so far, fetching extra pages {extra_pages[0]}-{extra_pages[-1]}...")
        known = set(ids)
        extra = [i for i in unique(i for page in page_ids(endpoint, extra_pages, query) for i in page) if i not in known]
        items += collect(extra, worker, limit - len(items), seen_titles, skipped)
    return items


def main():
    if not KEY:
        sys.exit(
            "TMDB_API_KEY is not set in this terminal.\n"
            "Set it first, e.g. in PowerShell:  $env:TMDB_API_KEY = \"<your key>\"\n"
            "then run:  python tools\\tmdb_import.py"
        )

    started = time.time()
    try:
        log(f"Fetching genres... ({WORKERS} parallel threads)")
        genres = set()
        for res in pmap(lambda k: get(f"/genre/{k}/list"), ["movie", "tv"]):
            for g in (res or {}).get("genres", []):
                genres.add(g["name"][:50])

        seen = set()
        skipped = {"invalid": 0, "duplicate": 0}

        log(f"Fetching movies: /discover/movie sort_by=vote_count.desc, pages {MOVIE_PAGES[0]}-{MOVIE_PAGES[-1]}...")
        movies = gather("/discover/movie", MOVIE_PAGES, MOVIE_EXTRA_PAGES, MOVIE_QUERY,
                        fetch_movie, MAX_MOVIES, seen, skipped)
        log(f"  -> {len(movies)} movies")

        log(f"Fetching series: /discover/tv sort_by=vote_count.desc vote_count.gte=10, pages "
            f"{TV_PAGES[0]}-{TV_PAGES[-1]} (seasons {SEASONS}, max {MAX_EPISODES} episodes each)...")
        series = gather("/discover/tv", TV_PAGES, TV_EXTRA_PAGES, TV_QUERY,
                        fetch_series, MAX_SERIES, seen, skipped)
        log(f"  -> {len(series)} series")
        log(f"  skipped: {skipped['duplicate']} duplicate titles, "
            f"{skipped['invalid']} without poster/episodes/details")
    except FatalError as e:
        sys.exit(str(e))

    for c in movies + series:
        genres.update(c["genres"])
    platforms = sorted({c["platform"] for c in movies + series})

    write_sql(sorted(genres), platforms, movies, series)
    log(f"Finished in {time.time() - started:.0f} s.")


def content_ref(title, ctype):
    return f"(SELECT content_id FROM content WHERE title = {q(title)} AND content_type = {q(ctype)})"


def user_ref(username):
    return f"(SELECT user_id FROM app_user WHERE username = {q(username)})"


# ---------- demo community ----------

# 40 demo reviewers. Their password_hash is the placeholder that Seed.cs replaces with a real
# PBKDF2 hash of "Seenit123!" when the API starts. The 4 users of sample_data.sql are not touched.
DEMO_REVIEWERS = [
    "movie_buff_21", "nora.watches", "cinephile_ali", "popcorn_pete", "film.freak.lea",
    "reel_mike", "the_screen_queen", "docu_dan", "kdrama_kim", "late_night_viewer",
    "emma_reviews", "scifi_sam", "horror_hannah", "binge_ben", "ayse.watches",
    "mert_movies", "zeynep_cinema", "couch_joe", "lucas.frames", "sofia_scenes",
    "plot_twist_paul", "mia_watchlist", "oscar_hunter", "retro_rita", "anime_alex",
    "can_series", "deniz.film", "elif_reviews", "noir_nick", "spoiler_free_sue",
    "weekend_will", "chloe_cine", "ravi_reels", "marta.movies", "tom_tv_time",
    "isla_indie", "hugo_classics", "grace.goes.to.movies", "yusuf_frames", "selin_series",
]
MAIN_USERS = ["sena", "sude", "melisa"]
MAIN_USER_REVIEWS = 8          # each main user also reviews a few titles (keeps their profile pages filled)

# Review sentences grouped by star rating, so text always matches the rating.
REVIEW_TEXTS = {
    5: [
        "A masterpiece, I could watch it again tomorrow.",
        "Absolutely brilliant from start to finish.",
        "One of the best things I have ever watched.",
        "Stunning in every way. The ending stayed with me for days.",
        "I loved every minute of it.",
        "Perfect pacing, perfect cast, perfect story.",
        "This is why I love watching films. Pure magic.",
        "An instant favourite. I have already recommended it to everyone.",
        "Incredible performances all around. Easily five stars.",
        "Gripping, emotional and beautifully made.",
        "Masterful storytelling, I was hooked the whole time.",
        "Worth every second. A true classic.",
        "Breathtaking visuals and a story that really matters.",
        "I can't stop thinking about it. Amazing.",
        "Flawless. I would give it six stars if I could.",
        "Everything works here, from the music to the last scene.",
        "Brilliant writing and unforgettable characters.",
    ],
    4: [
        "Really good, with just a few slow moments.",
        "Great watch, I enjoyed it a lot.",
        "Strong performances and a smart script.",
        "Very entertaining, I would happily watch it again.",
        "Not perfect, but definitely worth your time.",
        "Well made and engaging from the first scene.",
        "A solid story with some great moments.",
        "I liked it a lot, the second half is especially good.",
        "Beautifully shot and well acted.",
        "Smart, fun and surprisingly emotional.",
        "Better than I expected. Recommended.",
        "Great characters, though the ending felt a bit rushed.",
        "Very good overall, I'm glad I watched it.",
        "Clever and well paced, with a fantastic soundtrack.",
        "A really enjoyable watch with friends.",
        "Good story and a great atmosphere.",
    ],
    3: [
        "Fine for one watch, nothing special.",
        "It was okay. Some good scenes, some slow ones.",
        "Decent, but I expected more.",
        "Average. Good idea, uneven execution.",
        "Watchable, but I won't remember much of it.",
        "Some parts worked for me, others didn't.",
        "A mixed bag. The cast is better than the script.",
        "Not great, not terrible. Somewhere in the middle.",
        "Enjoyable enough on a lazy evening.",
        "The first half is strong, then it loses its way.",
        "Okay, but a little too long.",
        "It has its moments, but it never really clicked for me.",
        "Solid acting, forgettable story.",
        "Fine background watching, nothing more.",
        "I can see why people like it, but it was just okay for me.",
        "Middle of the road. Neither good nor bad.",
    ],
    2: [
        "Disappointing. I expected much more.",
        "Too slow and too long for me.",
        "A few good moments, but mostly dull.",
        "The story didn't make much sense.",
        "I struggled to stay interested.",
        "Weak script, even with a good cast.",
        "Not really my taste, it dragged on.",
        "Overhyped. I don't get the praise.",
        "Predictable from beginning to end.",
        "The characters felt flat and lifeless.",
        "I wanted to like it, but it just didn't work.",
        "Messy and forgettable.",
        "Some nice visuals, but nothing else.",
        "It felt much longer than it was.",
        "Boring for most of the runtime.",
        "Not for me. The tone was all over the place.",
    ],
    1: [
        "Could not finish it, really disappointing.",
        "A complete waste of time.",
        "One of the worst things I have watched this year.",
        "Terrible pacing and awful dialogue.",
        "I fell asleep twice. Avoid.",
        "Nothing about this worked for me.",
        "Painfully boring from start to finish.",
        "I regret watching this.",
        "The plot makes no sense at all.",
        "Weak acting, a weak story and an even weaker ending.",
        "I turned it off halfway through.",
        "Frustrating and pointless.",
        "Not worth the hype at all.",
        "Two hours I will never get back.",
        "Awful. I can't recommend it to anyone.",
        "Lazy writing and zero emotion.",
    ],
}
EMPTY_TEXT_CHANCE = 0.12       # some reviews are only a rating
REVIEW_DAYS_BACK = 730         # watch dates within the last 2 years


def demo_rating(rnd, vote_average):
    """TMDB score / 2, plus a small deviation of at most +-1 star, as an integer 1-5."""
    base = vote_average / 2 if vote_average is not None else 3.0
    noise = max(-1.0, min(1.0, rnd.gauss(0, 0.55)))
    return max(1, min(5, int(round(base + noise))))


def parse_date(text):
    try:
        return date.fromisoformat((text or "")[:10])
    except ValueError:
        return None


def write_sql(genres, platforms, movies, series):
    rnd = random.Random(31)  # fixed seed -> same demo data every run
    today = date.today()
    newest_allowed = today - timedelta(days=1)          # never in the future (also safe if loaded tomorrow)
    oldest_allowed = today - timedelta(days=REVIEW_DAYS_BACK)

    L = []
    L.append("-- Generated by tools/tmdb_import.py from TMDB data. Load AFTER schema.sql and sample_data.sql.")
    L.append("-- This product uses the TMDB API but is not endorsed or certified by TMDB.")
    L.append("BEGIN;")
    L.append("-- make sure the TMDB score columns exist (same as db/migrations/001_tmdb_rating.sql)")
    L.append("ALTER TABLE content ADD COLUMN IF NOT EXISTS tmdb_rating NUMERIC(3,1) CHECK (tmdb_rating BETWEEN 0 AND 10);")
    L.append("ALTER TABLE content ADD COLUMN IF NOT EXISTS tmdb_votes INTEGER CHECK (tmdb_votes >= 0);")
    L.append("TRUNCATE watched_episode, watchlist, review, content_genre, episode, content, genre, platform RESTART IDENTITY CASCADE;")
    L.append("")

    L.append("-- demo reviewers (password set to Seenit123! by the API on startup); existing users are kept")
    for u in DEMO_REVIEWERS:
        L.append("INSERT INTO app_user (username, email, password_hash, role) "
                 f"VALUES ({q(u)}, {q(u + '@seenit.local')}, 'PLACEHOLDER_HASH', 'member') ON CONFLICT DO NOTHING;")
    L.append("")

    L.append("-- genres")
    for g in genres:
        L.append(f"INSERT INTO genre (name) VALUES ({q(g)});")
    L.append("")
    L.append("-- platforms")
    for p in platforms:
        L.append(f"INSERT INTO platform (name, website) VALUES ({q(p)}, NULL);")
    L.append("")

    L.append("-- movies")
    for m in movies:
        L.append(
            "INSERT INTO content (title, content_type, release_year, description, duration_min, poster_url, platform_id, tmdb_rating, tmdb_votes) "
            f"VALUES ({q(m['title'])}, 'movie', {q(m['year'])}, {q(m['overview'])}, {q(m['runtime'])}, {q(m['poster'])}, "
            f"(SELECT platform_id FROM platform WHERE name = {q(m['platform'])}), {q(m['vote_average'])}, {q(m['vote_count'])});"
        )
    L.append("")
    L.append("-- series")
    for s in series:
        L.append(
            "INSERT INTO content (title, content_type, release_year, description, duration_min, poster_url, platform_id, tmdb_rating, tmdb_votes) "
            f"VALUES ({q(s['title'])}, 'series', {q(s['year'])}, {q(s['overview'])}, NULL, {q(s['poster'])}, "
            f"(SELECT platform_id FROM platform WHERE name = {q(s['platform'])}), {q(s['vote_average'])}, {q(s['vote_count'])});"
        )
    L.append("")

    L.append("-- content_genre")
    for c, ctype in [(m, "movie") for m in movies] + [(s, "series") for s in series]:
        for g in dict.fromkeys(c["genres"]):
            L.append(
                "INSERT INTO content_genre (content_id, genre_id) "
                f"SELECT c.content_id, g.genre_id FROM content c, genre g "
                f"WHERE c.title = {q(c['title'])} AND c.content_type = '{ctype}' AND g.name = {q(g)} "
                "ON CONFLICT DO NOTHING;"
            )
    L.append("")

    L.append("-- episodes")
    for s in series:
        for e in s["episodes"]:
            L.append(
                "INSERT INTO episode (content_id, content_type, season_no, episode_no, title, duration_min) "
                f"SELECT content_id, 'series', {e['season']}, {e['episode']}, {q(e['title'])}, {e['runtime']} "
                f"FROM content WHERE title = {q(s['title'])} AND content_type = 'series';"
            )
    L.append("")

    # ---------- demo reviews: 10-14 per title, each from a different user ----------
    titles = [(m, "movie") for m in movies] + [(s, "series") for s in series]
    reviewers = {}
    for c, ctype in titles:
        reviewers[(c["title"], ctype)] = rnd.sample(DEMO_REVIEWERS, rnd.randint(10, 14))
    # the 3 main demo users replace one reviewer on a few titles (count per title stays 10-14)
    for u in MAIN_USERS:
        for key in rnd.sample(list(reviewers), min(MAIN_USER_REVIEWS, len(reviewers))):
            names = reviewers[key]
            if u in names:
                continue
            for i, name in enumerate(names):
                if name not in MAIN_USERS:
                    names[i] = u
                    break

    L.append("-- demo reviews (rating follows the TMDB score, text matches the rating)")
    n_reviews = 0
    for c, ctype in titles:
        released = parse_date(c.get("released")) or oldest_allowed
        start = max(oldest_allowed, released)
        if start > newest_allowed:
            start = newest_allowed
        span = (newest_allowed - start).days
        used_texts = set()
        for u in reviewers[(c["title"], ctype)]:
            rating = demo_rating(rnd, c.get("vote_average"))
            text = None
            if rnd.random() >= EMPTY_TEXT_CHANCE:
                options = [t for t in REVIEW_TEXTS[rating] if t not in used_texts]
                text = rnd.choice(options)
                used_texts.add(text)
            watched = start + timedelta(days=rnd.randint(0, span))
            created_day = min(watched + timedelta(days=rnd.randint(0, 10)), newest_allowed)
            created = f"{created_day.isoformat()} {rnd.randint(8, 23):02d}:{rnd.randint(0, 59):02d}:{rnd.randint(0, 59):02d}"
            L.append(
                "INSERT INTO review (user_id, content_id, rating, review_text, watch_date, created_at) VALUES ("
                f"{user_ref(u)}, {content_ref(c['title'], ctype)}, {rating}, {q(text)}, "
                f"'{watched.isoformat()}', '{created}');"
            )
            n_reviews += 1
    L.append("")

    # ---------- watchlist + watched episodes for the main demo users ----------
    all_titles = [(c["title"], ctype) for c, ctype in titles]
    L.append("-- demo watchlist")
    wl = set()
    n_watchlist = 0
    while n_watchlist < min(10, len(all_titles) * len(MAIN_USERS)) and all_titles:
        u = rnd.choice(MAIN_USERS)
        t = rnd.choice(all_titles)
        if (u, t) in wl:
            continue
        wl.add((u, t))
        added = today - timedelta(days=rnd.randint(1, 60))
        L.append(f"INSERT INTO watchlist (user_id, content_id, added_date) VALUES ({user_ref(u)}, {content_ref(*t)}, '{added.isoformat()}');")
        n_watchlist += 1
    L.append("")

    L.append("-- demo watched episodes (each main user watches the first episodes of a series)")
    n_watched = 0
    if series:
        picks = rnd.sample(series, min(3, len(series)))
        for i, u in enumerate(MAIN_USERS):
            s = picks[i % len(picks)]
            for e in s["episodes"][:min(5, len(s["episodes"]))]:
                d = today - timedelta(days=rnd.randint(1, 30))
                L.append(
                    "INSERT INTO watched_episode (user_id, episode_id, watched_date) VALUES ("
                    f"{user_ref(u)}, (SELECT e.episode_id FROM episode e WHERE e.content_id = {content_ref(s['title'], 'series')} "
                    f"AND e.season_no = {e['season']} AND e.episode_no = {e['episode']}), '{d.isoformat()}');"
                )
                n_watched += 1
    L.append("")
    L.append("COMMIT;")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(L) + "\n")

    n_eps = sum(len(s["episodes"]) for s in series)
    print()
    print("Done. Wrote " + os.path.relpath(OUT))
    print(f"  genres: {len(genres)}  platforms: {len(platforms)}  movies: {len(movies)}  series: {len(series)}  episodes: {n_eps}")
    print(f"  demo users: {len(DEMO_REVIEWERS)}  reviews: {n_reviews}  watchlist: {n_watchlist}  watched episodes: {n_watched}")
    print()
    print("Load it with (PowerShell, from the project root), then restart the API so the demo passwords get hashed:")
    print('  & "C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe" -U postgres -h localhost -d seenit -f db\\tmdb_data.sql')


if __name__ == "__main__":
    main()
