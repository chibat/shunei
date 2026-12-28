DROP INDEX IF EXISTS idx_problems_user_email_hash;
ALTER TABLE problems DROP COLUMN user_email_hash;
