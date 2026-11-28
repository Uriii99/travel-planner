CREATE TABLE trips (
  id          TEXT PRIMARY KEY,
  data        TEXT NOT NULL,
  version     INTEGER NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

CREATE TABLE checklist_templates (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  data  TEXT NOT NULL
);
