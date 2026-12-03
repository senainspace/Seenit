-- Checks for the generated demo data. Run after loading db/tmdb_data.sql:
--   psql -U postgres -h localhost -d seenit -f tools\check_demo_data.sql
-- Every "problems" value should be 0.

\echo '--- counts'
SELECT (SELECT COUNT(*) FROM content WHERE content_type = 'movie')  AS movies,
       (SELECT COUNT(*) FROM content WHERE content_type = 'series') AS series,
       (SELECT COUNT(*) FROM episode) AS episodes,
       (SELECT COUNT(*) FROM review)  AS reviews,
       (SELECT COUNT(*) FROM app_user) AS users,
       (SELECT COUNT(*) FROM content WHERE tmdb_rating IS NULL) AS titles_without_tmdb_score;

\echo '--- reviews per title (expected 10-14)'
SELECT MIN(n) AS min_reviews, MAX(n) AS max_reviews, ROUND(AVG(n), 1) AS avg_reviews,
       COUNT(*) FILTER (WHERE n < 10) AS problems_titles_under_10
FROM (SELECT c.content_id, COUNT(r.review_id) AS n
      FROM content c LEFT JOIN review r ON r.content_id = c.content_id
      GROUP BY c.content_id) t;

\echo '--- text matches rating (negative words in 4-5 stars, praise in 1-2 stars)'
SELECT COUNT(*) FILTER (WHERE rating >= 4 AND review_text ~* '(disappoint|boring|waste|worst|awful|terrible|not for me|not really|regret|dull|could not finish|avoid)') AS problems_negative_text_high_rating,
       COUNT(*) FILTER (WHERE rating <= 2 AND review_text ~* '(masterpiece|brilliant|loved|amazing|flawless|perfect|favourite|recommended)') AS problems_positive_text_low_rating,
       COUNT(*) FILTER (WHERE review_text IS NULL) AS rating_only_reviews
FROM review;

\echo '--- same sentence twice on one title'
SELECT COUNT(*) AS problems_repeated_sentences
FROM (SELECT content_id, review_text FROM review WHERE review_text IS NOT NULL
      GROUP BY content_id, review_text HAVING COUNT(*) > 1) t;

\echo '--- dates'
SELECT COUNT(*) FILTER (WHERE watch_date > CURRENT_DATE) AS problems_future_watch_date,
       COUNT(*) FILTER (WHERE created_at > now()) AS problems_future_created_at,
       COUNT(*) FILTER (WHERE created_at::date < watch_date) AS problems_created_before_watched,
       COUNT(*) FILTER (WHERE watch_date < CURRENT_DATE - 731) AS problems_older_than_2_years
FROM review;

\echo '--- Seenit average vs TMDB score / 2 (should be close)'
SELECT ROUND(AVG(ABS(s.avg_rating - c.tmdb_rating / 2)), 2) AS mean_abs_difference,
       COUNT(*) FILTER (WHERE ABS(s.avg_rating - c.tmdb_rating / 2) > 1) AS problems_far_from_tmdb
FROM content c
JOIN (SELECT content_id, AVG(rating) AS avg_rating FROM review GROUP BY content_id) s ON s.content_id = c.content_id
WHERE c.tmdb_rating IS NOT NULL;

\echo '--- rating distribution by TMDB score band'
SELECT CASE WHEN c.tmdb_rating >= 8 THEN '8.0+' WHEN c.tmdb_rating >= 7 THEN '7.0-7.9'
            WHEN c.tmdb_rating >= 6 THEN '6.0-6.9' ELSE 'below 6' END AS tmdb_band,
       COUNT(*) FILTER (WHERE r.rating = 5) AS five, COUNT(*) FILTER (WHERE r.rating = 4) AS four,
       COUNT(*) FILTER (WHERE r.rating = 3) AS three, COUNT(*) FILTER (WHERE r.rating = 2) AS two,
       COUNT(*) FILTER (WHERE r.rating = 1) AS one
FROM review r JOIN content c ON c.content_id = r.content_id
GROUP BY 1 ORDER BY 1 DESC;

\echo '--- users with more than one review on the same title (UNIQUE rule)'
SELECT COUNT(*) AS problems_duplicate_user_title
FROM (SELECT user_id, content_id FROM review GROUP BY user_id, content_id HAVING COUNT(*) > 1) t;
