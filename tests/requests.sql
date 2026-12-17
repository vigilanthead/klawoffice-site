-- D1 binding CONTACT_DB. Only opaque random IDs, delivery state and expiry (UTC milliseconds).
CREATE TABLE IF NOT EXISTS callback_requests (
  request_id TEXT PRIMARY KEY NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','accepted','uncertain','rejected')),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS callback_expiry ON callback_requests(expires_at);
