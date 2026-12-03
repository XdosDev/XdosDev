-- Orders placed through the cart. Totals are computed on the server from the products table
-- at checkout time and copied here, so a later price change never alters a placed order.
CREATE TABLE orders (
  id                TEXT PRIMARY KEY,
  -- Random, unguessable; sent to Paystack as the transaction reference and used in the order URL.
  reference         TEXT NOT NULL UNIQUE,
  -- pending: waiting for payment · paid: Paystack confirmed the full amount
  -- failed: payment failed or was abandoned · needs_review: paid amount didn't match the order
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'needs_review')),
  customer_name     TEXT NOT NULL,
  customer_phone    TEXT NOT NULL,
  customer_email    TEXT NOT NULL,
  delivery_address  TEXT NOT NULL,
  note              TEXT,
  subtotal_kobo     INTEGER NOT NULL CHECK (subtotal_kobo >= 0),
  delivery_kobo     INTEGER NOT NULL CHECK (delivery_kobo >= 0),
  total_kobo        INTEGER NOT NULL CHECK (total_kobo = subtotal_kobo + delivery_kobo),
  paystack_transaction_id TEXT,
  paid_kobo         INTEGER,
  paid_at           TEXT,
  status_reason     TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_orders_status_created ON orders (status, created_at);
CREATE INDEX idx_orders_created ON orders (created_at);

CREATE TABLE order_items (
  id               TEXT PRIMARY KEY,
  order_id         TEXT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id       TEXT NOT NULL,
  product_name     TEXT NOT NULL,
  unit_price_kobo  INTEGER NOT NULL CHECK (unit_price_kobo >= 0),
  quantity         INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  line_total_kobo  INTEGER NOT NULL CHECK (line_total_kobo = unit_price_kobo * quantity)
);

CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_order_items_product ON order_items (product_id);

-- One row per Paystack event processed, so a webhook delivered twice is applied once.
CREATE TABLE payment_events (
  id           TEXT PRIMARY KEY,
  event_key    TEXT NOT NULL UNIQUE,
  reference    TEXT NOT NULL,
  event        TEXT NOT NULL,
  received_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_payment_events_reference ON payment_events (reference);
