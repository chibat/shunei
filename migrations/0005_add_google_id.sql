ALTER TABLE problems ADD COLUMN google_id TEXT;

CREATE INDEX idx_problems_google_id
ON problems(google_id, id);
