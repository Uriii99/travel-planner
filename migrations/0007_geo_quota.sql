-- Issue #91: how many requests each Vietnamese geocoder was sent, per day (YYYY-MM-DD,
-- Vietnam time) or per month (YYYY-MM). Counts only, never the answers. BOTH are hard-capped
-- in code (worker/geo/providers.ts): VietMap 500 a day, Goong per day and per month. A use
-- is reserved before sending and given back only if the request was never sent.
CREATE TABLE geo_quota (
  provider TEXT NOT NULL,
  period   TEXT NOT NULL,
  used     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, period)
);
