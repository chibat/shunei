CREATE TABLE google_oauth_states (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_google_oauth_states_expires_at
ON google_oauth_states(expires_at);
