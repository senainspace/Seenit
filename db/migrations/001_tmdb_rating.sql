-- Migration 001: TMDB score columns on content (for databases created before they were added to schema.sql).
-- Safe to run more than once.
ALTER TABLE content ADD COLUMN IF NOT EXISTS tmdb_rating NUMERIC(3,1) CHECK (tmdb_rating BETWEEN 0 AND 10);
ALTER TABLE content ADD COLUMN IF NOT EXISTS tmdb_votes  INTEGER      CHECK (tmdb_votes >= 0);
CREATE INDEX IF NOT EXISTS idx_content_tmdb_rating ON content (tmdb_rating);
