CREATE TABLE ai_generation_usage (
  google_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count BETWEEN 1 AND 3),
  PRIMARY KEY (google_id, usage_date)
);
