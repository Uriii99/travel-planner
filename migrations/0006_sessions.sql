-- Issue #44: server-side sessions. Each sign-in gets a row; the session token carries its
-- id and the auth middleware joins it with users on every request (same single read as
-- the token_version check before). Logout deletes the row, so a copied cookie dies at
-- once; expires_at (epoch ms) is the absolute cap that sliding renewal cannot extend.
-- Tokens issued before this migration carry no session id and are refused: everyone
-- signs in once more after the deploy.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions (user_id);
