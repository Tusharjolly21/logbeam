-- Weekly and monthly email reports (apps/web lib/reports).

-- Who gets which report of which site. Each member turns their own on, under Settings > Notifications.
CREATE TABLE IF NOT EXISTS email_report_subscriptions (
  user_id           text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id           text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  frequency         text NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
  -- Random, and stored as is because every email carries it: it only lets its holder stop this one report.
  unsubscribe_token text NOT NULL UNIQUE CHECK (char_length(unsubscribe_token) BETWEEN 20 AND 100),
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, site_id, frequency)
);
CREATE INDEX IF NOT EXISTS email_report_subscriptions_site_idx ON email_report_subscriptions (site_id);

-- Reports already sent: one row per person, site, kind and period, so each goes out once.
CREATE TABLE IF NOT EXISTS email_report_sends (
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id      text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  frequency    text NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
  period_start date NOT NULL,
  sent_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, site_id, frequency, period_start)
);
