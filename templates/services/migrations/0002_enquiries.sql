-- Booking requests and enquiries sent from the site's form. This is personal data (and, for a
-- clinic, possibly health data): never exposed by a public API, kept only as long as the
-- privacy notice says. service_name is copied so the record stays readable if a service is removed.
CREATE TABLE enquiries (
  id             TEXT PRIMARY KEY,
  reference      TEXT NOT NULL UNIQUE,
  service_id     TEXT REFERENCES services (id) ON DELETE SET NULL,
  service_name   TEXT,
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  email          TEXT,
  preferred_date TEXT,
  time_of_day    TEXT CHECK (time_of_day IS NULL OR time_of_day IN ('morning', 'afternoon', 'evening')),
  message        TEXT,
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  consent_at     TEXT NOT NULL,
  -- SHA-256 of the sender's IP address, used only to limit spam; cleared after 30 days.
  ip_hash        TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_enquiries_created ON enquiries (created_at);
CREATE INDEX idx_enquiries_status ON enquiries (status, created_at);
CREATE INDEX idx_enquiries_ip ON enquiries (ip_hash, created_at);
CREATE INDEX idx_enquiries_service ON enquiries (service_id);
CREATE INDEX idx_enquiries_updated ON enquiries (updated_at);
