CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  billing_interval TEXT NOT NULL,
  interval_count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  mandate_id TEXT,
  payment_method_id TEXT,
  card_last4 TEXT,
  card_brand TEXT,
  status TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'paused', 'cancelled')),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  next_billing_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_customer_id ON subscriptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_next_billing_at ON subscriptions(next_billing_at);

-- Append-only. Rows here are the evidence a merchant would produce in a
-- dispute (consent artifact, notice record) — update/delete only ever
-- happens by mistake, never as normal operation.
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN (
    'consent_given',
    'notice_due',
    'notice_sent',
    'charge_attempted',
    'charge_succeeded',
    'charge_failed',
    'charge_deferred',
    'cancelled'
  )),
  occurred_at TEXT NOT NULL,
  payment_id TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_subscription_occurred ON events(subscription_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
