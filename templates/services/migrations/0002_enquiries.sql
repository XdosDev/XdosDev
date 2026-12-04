-- Bookings and enquiries sent through the site's form. The owner follows up by phone or WhatsApp.
CREATE TABLE enquiries (
  id              TEXT PRIMARY KEY,
  reference       TEXT NOT NULL UNIQUE,
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL,
  email           TEXT,
  service_id      TEXT REFERENCES services (id) ON DELETE SET NULL,
  service_name    TEXT,
  preferred_date  TEXT,
  message         TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_enquiries_status_created ON enquiries (status, created_at);
CREATE INDEX idx_enquiries_created ON enquiries (created_at);
CREATE INDEX idx_enquiries_service ON enquiries (service_id);
