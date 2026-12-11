-- Issue #91: how many lookups each Vietnamese geocoder took, per day (YYYY-MM-DD) or per
-- month (YYYY-MM). Counts only, never the answers. Goong bills after its credit, so it
-- is capped in code (worker/geo/providers.ts); VietMap is counted to see what is left.
CREATE TABLE geo_quota (
  provider TEXT NOT NULL,
  period   TEXT NOT NULL,
  used     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, period)
);
