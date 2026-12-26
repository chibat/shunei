CREATE TABLE user_accounts (
  google_id TEXT PRIMARY KEY NOT NULL,
  presets_seeded INTEGER NOT NULL DEFAULT 0 CHECK (presets_seeded IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
