-- Multi-user support. Existing trips belong to the pre-multi-user deployment; they keep
-- user_id = '' until the first registered user claims them (done in the register route).
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL CHECK (length(username) BETWEEN 3 AND 32),
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

ALTER TABLE trips ADD COLUMN user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE checklist_templates ADD COLUMN user_id TEXT NOT NULL DEFAULT '';

-- Every trips query filters by user, so this index is the hot path.
CREATE INDEX idx_trips_user ON trips (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_checklist_templates_user ON checklist_templates (user_id);
