-- Seenit - Phase 3 database objects (triggers, views, stored procedures). Run after the data scripts.

CREATE OR REPLACE FUNCTION fn_check_watch_date() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.watch_date IS NOT NULL AND EXTRACT(YEAR FROM NEW.watch_date) <
     (SELECT release_year FROM content WHERE content_id = NEW.content_id) THEN
    RAISE EXCEPTION 'Watch date cannot be before the release year' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_check_watch_date ON review;
CREATE TRIGGER trg_check_watch_date BEFORE INSERT OR UPDATE ON review
FOR EACH ROW EXECUTE FUNCTION fn_check_watch_date();

CREATE OR REPLACE FUNCTION fn_clean_watchlist() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM watchlist WHERE user_id = NEW.user_id AND content_id = NEW.content_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_clean_watchlist ON review;
CREATE TRIGGER trg_clean_watchlist AFTER INSERT ON review
FOR EACH ROW EXECUTE FUNCTION fn_clean_watchlist();

CREATE OR REPLACE FUNCTION fn_protect_last_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role <> 'admin')
     AND (SELECT COUNT(*) FROM app_user WHERE role = 'admin') = 1 THEN
    RAISE EXCEPTION 'The last administrator cannot be removed' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_last_admin ON app_user;
CREATE TRIGGER trg_protect_last_admin BEFORE DELETE OR UPDATE OF role ON app_user
FOR EACH ROW EXECUTE FUNCTION fn_protect_last_admin();

CREATE OR REPLACE VIEW v_content_rating AS
SELECT c.content_id, c.title, c.content_type,
       COUNT(r.review_id) AS review_count, ROUND(AVG(r.rating), 2) AS avg_rating
FROM content c LEFT JOIN review r ON r.content_id = c.content_id
GROUP BY c.content_id;

CREATE OR REPLACE VIEW v_series_progress AS
SELECT w.user_id, e.content_id, c.title, COUNT(*) AS watched,
       (SELECT COUNT(*) FROM episode x WHERE x.content_id = e.content_id) AS total
FROM watched_episode w
JOIN episode e ON e.episode_id = w.episode_id
JOIN content c ON c.content_id = e.content_id
GROUP BY w.user_id, e.content_id, c.title;

CREATE OR REPLACE VIEW v_content_details AS
SELECT c.content_id, c.title, c.release_year, p.name AS platform,
       STRING_AGG(g.name, ', ' ORDER BY g.name) AS genres
FROM content c JOIN platform p ON p.platform_id = c.platform_id
LEFT JOIN content_genre cg ON cg.content_id = c.content_id
LEFT JOIN genre g ON g.genre_id = cg.genre_id
GROUP BY c.content_id, p.name;

CREATE OR REPLACE PROCEDURE sp_add_season(p_content int, p_season int, p_count int, p_duration int)
LANGUAGE plpgsql AS $$
BEGIN
  IF p_count < 1 THEN RAISE EXCEPTION 'Episode count must be positive' USING ERRCODE = 'check_violation'; END IF;
  INSERT INTO episode (content_id, season_no, episode_no, title, duration_min)
  SELECT p_content, p_season, n, 'Episode ' || n, p_duration
  FROM generate_series(1, p_count) AS n;
END $$;

CREATE OR REPLACE PROCEDURE sp_mark_season_watched(p_user int, p_content int, p_season int)
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO watched_episode (user_id, episode_id)
  SELECT p_user, episode_id FROM episode
  WHERE content_id = p_content AND season_no = p_season
  ON CONFLICT DO NOTHING;
END $$;
