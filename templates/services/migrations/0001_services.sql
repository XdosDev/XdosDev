-- What this business offers (consultations, classes, services). Shown on the home page and
-- offered in the booking / enquiry form. Prices are optional and stored in kobo.
CREATE TABLE services (
  id               TEXT PRIMARY KEY,
  slug             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description      TEXT,
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 5 AND 1440),
  price_from_kobo  INTEGER CHECK (price_from_kobo IS NULL OR price_from_kobo >= 0),
  active           INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_services_list ON services (active, sort_order, created_at);
