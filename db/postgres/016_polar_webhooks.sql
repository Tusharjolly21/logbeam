-- Polar joins Dodo Payments and Stripe as a revenue webhook provider (see 014_revenue_webhooks.sql).
ALTER TABLE site_revenue_webhooks DROP CONSTRAINT IF EXISTS site_revenue_webhooks_provider_check;
ALTER TABLE site_revenue_webhooks ADD CONSTRAINT site_revenue_webhooks_provider_check CHECK (provider IN ('dodo', 'stripe', 'polar'));
