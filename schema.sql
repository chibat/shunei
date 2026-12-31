-- Consolidated baseline for an empty D1 database.
-- Do not run this against a database that already contains application data.

CREATE TABLE problems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  japanese TEXT NOT NULL,
  english TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
  google_id TEXT
);

CREATE INDEX idx_problems_google_id
ON problems(google_id, id);

CREATE TABLE google_oauth_states (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_google_oauth_states_expires_at
ON google_oauth_states(expires_at);

CREATE TABLE user_accounts (
  google_id TEXT PRIMARY KEY NOT NULL,
  presets_seeded INTEGER NOT NULL DEFAULT 0 CHECK (presets_seeded IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ai_generation_usage (
  google_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count BETWEEN 1 AND 3),
  PRIMARY KEY (google_id, usage_date)
);

CREATE TABLE problem_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (google_id) REFERENCES user_accounts(google_id) ON DELETE CASCADE
);

CREATE INDEX idx_problem_sets_google_id
ON problem_sets(google_id, id);

CREATE TABLE problem_set_items (
  problem_set_id INTEGER NOT NULL,
  problem_id INTEGER NOT NULL,
  PRIMARY KEY (problem_set_id, problem_id),
  FOREIGN KEY (problem_set_id) REFERENCES problem_sets(id) ON DELETE CASCADE,
  FOREIGN KEY (problem_id) REFERENCES problems(id) ON DELETE CASCADE
);

CREATE INDEX idx_problem_set_items_problem_id
ON problem_set_items(problem_id);

-- Register the migrations represented by this baseline so future migrations
-- can continue to be applied with Wrangler without replaying the old schema.
CREATE TABLE d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO d1_migrations (id, name) VALUES
  (1, '0001_create_problems.sql'),
  (2, '0002_add_problem_checked.sql'),
  (3, '0003_remove_category.sql'),
  (4, '0004_add_problem_owner.sql'),
  (5, '0005_add_google_id.sql'),
  (6, '0006_add_google_oauth_states.sql'),
  (7, '0007_add_user_accounts.sql'),
  (8, '0008_add_ai_generation_usage.sql'),
  (9, '0009_remove_user_email_hash.sql'),
  (10, '0010_create_problem_sets.sql');
