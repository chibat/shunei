ALTER TABLE problems ADD COLUMN user_email_hash TEXT;

CREATE INDEX idx_problems_user_email_hash
ON problems(user_email_hash, id);
