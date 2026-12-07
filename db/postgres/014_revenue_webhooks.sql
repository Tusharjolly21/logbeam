-- Payment provider webhooks (Dodo Payments first): the provider posts purchases and refunds to
-- the collector at /v1/webhooks/<provider>/<webhook_id>. The provider's signing secret is needed
-- to check every delivery, so it cannot be hashed: it is stored sealed with AES-256-GCM under
-- LOGBEAM_SECRETS_KEY (see packages/sites/src/secret-box.ts). One connection per site and provider.
-- The row is made first (the provider needs our URL before it shows its secret), so the secret
-- starts empty; deliveries are refused until it is saved.
CREATE TABLE IF NOT EXISTS site_revenue_webhooks (
  site_id         text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  provider        text NOT NULL CHECK (provider IN ('dodo')),
  webhook_id      text NOT NULL UNIQUE,
  sealed_secret   text,
  secret_saved_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (site_id, provider)
);
