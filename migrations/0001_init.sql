CREATE TABLE trips (
  id          TEXT PRIMARY KEY,
  data        TEXT NOT NULL CHECK (json_valid(data)),
  version     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

CREATE TABLE checklist_templates (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  data  TEXT NOT NULL CHECK (json_valid(data))
);
