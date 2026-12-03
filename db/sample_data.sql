-- Sample data (password_hash values are placeholders; the app creates real hashes on register)
INSERT INTO app_user (username, email, password_hash, role) VALUES
 ('admin', 'admin@seenit.local', 'PLACEHOLDER_HASH', 'admin'),
 ('sena',  'sena@seenit.local',  'PLACEHOLDER_HASH', 'member'),
 ('sude',  'sude@seenit.local',  'PLACEHOLDER_HASH', 'member'),
 ('melisa','melisa@seenit.local','PLACEHOLDER_HASH', 'member');

INSERT INTO platform (name, website) VALUES
 ('Netflix','https://www.netflix.com'), ('Disney+','https://www.disneyplus.com'),
 ('Prime Video','https://www.primevideo.com'), ('Max','https://www.max.com');

INSERT INTO genre (name) VALUES ('Drama'),('Comedy'),('Sci-Fi'),('Thriller'),('Crime'),('Animation');

INSERT INTO content (title, content_type, release_year, description, duration_min, platform_id) VALUES
 ('Inception','movie',2010,'A thief enters people''s dreams to steal secrets.',148,4),
 ('Interstellar','movie',2014,'Explorers travel through a wormhole to save humanity.',169,3),
 ('The Godfather','movie',1972,'The aging head of a crime family hands power to his son.',175,3),
 ('Breaking Bad','series',2008,'A chemistry teacher becomes a drug producer.',NULL,1),
 ('Stranger Things','series',2016,'Kids in a small town face supernatural events.',NULL,1),
 ('Friends','series',1994,'Six friends live and work in New York.',NULL,4);

INSERT INTO content_genre (content_id, genre_id) VALUES
 (1,3),(1,4),(2,3),(2,1),(3,5),(3,1),(4,1),(4,5),(5,3),(5,4),(6,2);

INSERT INTO episode (content_id, season_no, episode_no, title, duration_min) VALUES
 (4,1,1,'Pilot',58),(4,1,2,'Cat''s in the Bag...',48),(4,1,3,'...And the Bag''s in the River',48),
 (5,1,1,'The Vanishing of Will Byers',47),(5,1,2,'The Weirdo on Maple Street',55),
 (6,1,1,'The Pilot',22),(6,1,2,'The One with the Sonogram at the End',22);

INSERT INTO review (user_id, content_id, rating, review_text, watch_date) VALUES
 (2,1,5,'Mind-blowing.','2026-10-12'),
 (3,1,4,'Great but confusing.','2026-10-20'),
 (2,4,5,'Best series ever.','2026-11-01'),
 (4,6,3,NULL,'2026-11-10');

INSERT INTO watched_episode (user_id, episode_id, watched_date) VALUES (2,1,'2026-11-01'),(2,2,'2026-11-02'),(3,4,'2026-11-05');
INSERT INTO watchlist (user_id, content_id) VALUES (2,2),(2,5),(3,3);
