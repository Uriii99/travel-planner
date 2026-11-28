-- Rate limiting for the auth endpoints (login/register/reset-password share the budget).
-- Rows are keyed per IP / per username; the atomic upsert in worker/auth/rateLimit.ts
-- resets expired windows and sweeps stale rows so the table cannot grow forever.
CREATE TABLE login_attempts (
  key          TEXT PRIMARY KEY,  -- 'ip:<ip>' per-IP window, 'user:<name>' per-username window
  window_start INTEGER NOT NULL,  -- ms epoch of the start of the current counting window
  failures     INTEGER NOT NULL DEFAULT 0
);
