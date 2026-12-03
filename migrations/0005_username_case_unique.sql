-- Issue #34: usernames became case-SENSITIVE (stored and compared exactly as typed), but
-- two accounts that differ only in case ("Alice" / "alice") must never coexist — confusion
-- and impersonation. The UNIQUE on username alone is case-sensitive (SQLite BINARY), so
-- this index enforces it on lower(username), also against two registrations racing.
-- Safe on existing data: every account created before #34 was stored lowercase.
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username));
