-- Seenit database schema (PostgreSQL) - CME 3401 Term Project, Group 31
DROP TABLE IF EXISTS query_log, watchlist, watched_episode, review, content_genre, episode, content, genre, platform, app_user CASCADE;

CREATE TABLE app_user (
    user_id       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    join_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    role          VARCHAR(10)  NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin'))
);

CREATE TABLE platform (
    platform_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(50) NOT NULL UNIQUE,
    website     VARCHAR(255)
);

CREATE TABLE genre (
    genre_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name     VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE content (
    content_id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title        VARCHAR(200) NOT NULL,
    content_type VARCHAR(10)  NOT NULL CHECK (content_type IN ('movie','series')),
    release_year SMALLINT CHECK (release_year >= 1888),
    description  TEXT,
    duration_min INTEGER CHECK (duration_min > 0),
    poster_url   VARCHAR(500),
    platform_id  INTEGER NOT NULL REFERENCES platform(platform_id),
    tmdb_rating  NUMERIC(3,1) CHECK (tmdb_rating BETWEEN 0 AND 10),   -- TMDB vote_average (0-10)
    tmdb_votes   INTEGER CHECK (tmdb_votes >= 0),                      -- TMDB vote_count
    UNIQUE (content_id, content_type)
);

CREATE TABLE episode (
    episode_id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    content_id   INTEGER NOT NULL,
    content_type VARCHAR(10) NOT NULL DEFAULT 'series' CHECK (content_type = 'series'),
    season_no    INTEGER NOT NULL CHECK (season_no > 0),
    episode_no   INTEGER NOT NULL CHECK (episode_no > 0),
    title        VARCHAR(200),
    duration_min INTEGER CHECK (duration_min > 0),
    FOREIGN KEY (content_id, content_type) REFERENCES content(content_id, content_type) ON DELETE CASCADE,
    UNIQUE (content_id, season_no, episode_no)
);

CREATE TABLE content_genre (
    content_id INTEGER NOT NULL REFERENCES content(content_id) ON DELETE CASCADE,
    genre_id   INTEGER NOT NULL REFERENCES genre(genre_id) ON DELETE CASCADE,
    PRIMARY KEY (content_id, genre_id)
);

CREATE TABLE review (
    review_id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
    content_id  INTEGER NOT NULL REFERENCES content(content_id) ON DELETE CASCADE,
    rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT,
    watch_date  DATE CHECK (watch_date <= CURRENT_DATE),
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, content_id)
);

CREATE TABLE watched_episode (
    user_id      INTEGER NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
    episode_id   INTEGER NOT NULL REFERENCES episode(episode_id) ON DELETE CASCADE,
    watched_date DATE NOT NULL DEFAULT CURRENT_DATE CHECK (watched_date <= CURRENT_DATE),
    PRIMARY KEY (user_id, episode_id)
);

CREATE TABLE watchlist (
    user_id    INTEGER NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
    content_id INTEGER NOT NULL REFERENCES content(content_id) ON DELETE CASCADE,
    added_date DATE NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (user_id, content_id)
);

CREATE TABLE query_log (
    log_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sql_text    TEXT NOT NULL,
    executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_content_title ON content (title);
CREATE INDEX idx_content_year  ON content (release_year);
CREATE INDEX idx_content_tmdb_rating ON content (tmdb_rating);
