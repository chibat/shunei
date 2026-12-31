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
