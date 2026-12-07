-- Stripe joins Dodo Payments as a revenue webhook provider (see 014_revenue_webhooks.sql).
-- Stripe signing secrets ("whsec_" and letters and digits) are sealed the same way.
ALTER TABLE site_revenue_webhooks DROP CONSTRAINT IF EXISTS site_revenue_webhooks_provider_check;
ALTER TABLE site_revenue_webhooks ADD CONSTRAINT site_revenue_webhooks_provider_check CHECK (provider IN ('dodo', 'stripe'));
