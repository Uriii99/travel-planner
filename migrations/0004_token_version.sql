-- Per-user session invalidation: password reset bumps token_version, which is embedded
-- in the session cookie payload — old sessions stop matching and die immediately.
ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
