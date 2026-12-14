# @logbeam/billing

Plans, subscriptions, checkout and webhooks through a payment provider (Dodo Payments since Dec 14, 2026; Polar before, kept serving the subscriptions it sold), and monthly event-limit enforcement for LogBeam Cloud.
Self-hosted builds skip all of it: create the service without a `provider` and do not pass `allowCollection` to the collector.

## Pieces

| Module | Role |
|---|---|
| `plans.ts` | Plan catalog (volume tiers). `DEFAULT_CATALOG` is the launch ladder from `docs/spec/v1.md`. Pass `free` to `createCatalog` to add a permanent free plan. |
| `subscription.ts` | Provider-neutral subscription state and `resolveEntitlement` (what a workspace may use now). |
| `usage.ts` | Soft limit: warn at 80%, over at 100%, block at 120%. Metering period is the UTC calendar month. |
| `service.ts` | `createBillingService`: trial start, checkout, webhook handling, status. |
| `quota.ts` | `createQuotaGate`: cached per-workspace allow/deny for the collector. Fails open. |
| `polar/` | Polar adapter (sold LogBeam Cloud plans Dec 12 to 14, 2026; now retired, see "Switching providers"): Standard Webhooks signature check (both kinds of Polar secret), checkout with the card trial, change plan, cancel at period end, customer portal, product setup script. |
| `dodo/` | Dodo adapter (the provider LogBeam Cloud sells through): Standard Webhooks signature check (WebCrypto), checkout in the buyer's currency, change plan, cancel at period end, customer portal, product and local-price setup script. |
| `product-map.ts` | Parses a provider's `*_PRODUCTS` env value and lists plans that have no product. |
| `postgres-store.ts` | `BillingStore` for `db/postgres/003_billing.sql` and `023_subscription_changes.sql` (pending cancellation, scheduled change). |
| `usage-alerts.ts` | `createUsageAlerts`: the 80% and 100% quota emails, each at most once per workspace and month. Ports: `UsageAlertStore`, `UsageAlertNotifier`. |
| `postgres-usage-alerts.ts` | `UsageAlertStore` for `db/postgres/012_usage_alerts.sql`, plus the list of workspaces a full run walks. |
| `clickhouse-usage.ts` | `UsageSource` counting `uniqExact(event_id)` over a workspace's sites. |

## Lifecycle

1. Workspace created: no plan yet (`entitlement.source` is `none`, so the collector accepts no events). `getStatus` reports `trialOfferDays` (14) while the workspace never had a provider subscription.
2. Customer picks a plan: `startCheckout(...)` returns the provider's checkout URL. The Dodo details are below; Polar works the same way (see "Polar"). The customer enters a card there. A first subscription gets the free trial (`subscription_data.trial_period_days`, always sent explicitly, 0 when the trial was used): Dodo saves the card with a $0 authorization, reports the subscription `active`, and charges it automatically when the trial ends. The workspace id travels in checkout metadata.
   During the trial the subscription is `active` with `trialEndsAt` (Dodo `created_at` + `trial_period_days`) in the future, and `resolveEntitlement` reports source `trial` with the chosen plan's limits (`inCardTrial`). Cancelling then ends it at the trial end with no charge. A plan change during the trial applies at once with no charge and keeps the trial end (`prorated_immediately_keep_cycle`, which needs every product to carry the trial too). Old no-card `trialing` rows (before Dec 2026) keep working until they end; nothing creates new ones.
3. The provider calls the webhook route: pass the raw body and headers to `handleWebhook`. Answer 401 for `invalid_signature`, 400 for other errors (the provider retries), 200 otherwise.
4. Collector: `allowCollection: gate.allows`, where `gate = createQuotaGate({ workspaceOfSite, status: billing.getStatus })`. A blocked workspace gets 402 `plan_limit_reached`.

5. Plan changes (`changePlan`): an upgrade applies now and charges the prorated difference; a downgrade is scheduled for the renewal so the customer keeps what they paid for. Picking the current plan while a downgrade waits drops it (`cancelScheduledChange` does the same). A declined card leaves the plan unchanged. `setCancelAtPeriodEnd(id, true|false)` cancels at the end of the paid period or takes that back. `openPortal` returns a short-lived link to the provider's portal for the card and invoices, in any paid state. None of these write stored state: the provider's webhook that follows is the only writer, so a request the provider later reverses never shows as applied.

6. Quota emails: `alerts.checkWorkspace(id, status?)` after a dashboard load and `alerts.run()` hourly. A workspace gets the 80% email from the warning level and the 100% email from the limit; one that jumps past 100% gets only the 100% one. Claims are recorded before sending and released if sending fails, so the next check retries. Workspaces without a plan (limit 0) get nothing.

Webhook handling is idempotent and ordered: state only moves forward by event time, and events for an older provider subscription cannot overwrite the one the workspace is paying for.

## Polar

Polar sold LogBeam Cloud plans from Dec 12 to Dec 14, 2026 (merchant of record; pays out to Indian bank accounts through Stripe Connect Express). Its settings stay on `logbeam-web`, so it keeps serving any subscription it sold. Env:

| Env | Meaning |
|---|---|
| `POLAR_ACCESS_TOKEN` | Organization access token (`polar_oat_...`). Scopes: products read/write, checkouts write, subscriptions read/write, customer sessions write. Server only. |
| `POLAR_WEBHOOK_SECRET` | Secret of the webhook endpoint (`https://<app>/api/billing/webhook`, format Raw, all `subscription.*` events). Both the newer Standard Webhooks secrets and the older ones verify. |
| `POLAR_MODE` | `sandbox` (sandbox-api.polar.sh, its own account and token) or `production`. |
| `POLAR_PRODUCTS` | Same shape as `DODO_PRODUCTS`. Parse with `parsePolarProducts`. |
| `BILLING_PROVIDER` | `polar` or `dodo`: which one sells new plans. Needed only when both providers are configured; the other is retired. |

How Polar maps onto LogBeam:
- Checkout (`POST /v1/checkouts/`) always says the trial: `trial_interval: "day"`, `trial_interval_count: 14`, or `allow_trial: false` once a workspace used it. Polar takes the card at checkout and charges it when the trial ends. The workspace id travels in checkout metadata, which Polar copies onto the subscription.
- Status `trialing` is stored as `active` with `trialEndsAt` = `trial_end`; `unpaid` and `paused` are `on_hold`; `canceled` (the subscription has ended) is `cancelled` with `currentPeriodEnd` = `ended_at`, so access stops when Polar ended it. A cancellation that waits for the period end stays `active` with `cancel_at_period_end`.
- Plan changes (`PATCH /v1/subscriptions/{id}`): upgrades `proration_behavior: "invoice"` (charged now; a declined card answers 402 and nothing changes), downgrades `"next_period"` (shown from `pending_update`), during a trial `"prorate"` (nothing charged now). `{ "pending_update": null }` drops a waiting downgrade.
- Events are ordered by the subscription's `modified_at` (then `created_at`), so a retried older delivery cannot roll state back. 402, 403 and 409 answers are conflicts the customer can retry.
- Portal: `POST /v1/customer-sessions/` returns `customer_portal_url`.
- Turn on "Prevent trial abuse" in Polar (Settings > Subscriptions) as a second guard; LogBeam already offers the trial once per workspace.
- Local currencies: every product has a price in 116 of the 126 currencies Polar charges in (`src/regional-prices.ts`; the other ten would pass Polar's largest price on the biggest plan): the dollar price x the exchange rate of `PRICE_RATES_DATE` x a price level by purchasing power (full, 80%, 60%, 45%), rounded to a clean amount, yearly = 10 local months. Zero-decimal currencies (yen, won) are in whole units, except ISK, which Stripe and Polar take in hundredths. Polar picks the buyer's currency from `customer_ip_address`, which checkout sends when it has a real address; elsewhere it falls back to US dollars. Plan changes keep the subscription's currency, which every product has. Changing a level or the rates changes new products only: the setup script adds prices in missing currencies but never edits a price already in Polar.

`src/polar/products-cli.ts` creates the 12 products (`POLAR_ACCESS_TOKEN=... POLAR_MODE=sandbox node packages/billing/src/polar/products-cli.ts`) exactly like the Dodo script below. On LogBeam Cloud the **Polar setup** workflow (`.github/workflows/polar-setup.yml`) runs it and puts the `POLAR_*` settings on `logbeam-web` (and `BILLING_PROVIDER=polar` only when "sell with Polar" is ticked); it reads the secrets `POLAR_SANDBOX_ACCESS_TOKEN` / `POLAR_SANDBOX_WEBHOOK_SECRET` (or the `PRODUCTION` pair).

## Configuration (Cloud, Dodo)

| Env | Meaning |
|---|---|
| `DODO_API_KEY` | Secret API key (test or live). Server only. |
| `DODO_WEBHOOK_SECRET` | `whsec_...` signing secret of the webhook endpoint. |
| `DODO_MODE` | `test` or `live`. |
| `DODO_PRODUCTS` | JSON array mapping Dodo products to plans: `[{"productId":"pdt_...","planId":"1m","interval":"month"}, ...]`. Parse with `parseDodoProducts`. |

Create one Dodo subscription product per plan and interval (12 for the launch ladder), priced to match the catalog, each with the catalog's trial days on its price.

Local currencies: each product is in Dodo's by-currency pricing mode with a localized price in the 80 currencies of `DODO_CURRENCIES` (`src/regional-prices.ts`, same amounts as Polar had). Checkout always sends `billing_currency` (the buyer's pick on the Billing page, checked with `canPayIn`, else their country's currency) and `billing_address.country` (Cloudflare's), and turns Dodo's own currency switch off, so nobody can pick a cheaper country's price at checkout. Dodo charges exactly the localized price (its Adaptive Currency fee is not added when one matches). Adaptive Currency must be on in the Dodo dashboard (Settings > Business).

### Creating the products

Don't make them by hand. `src/dodo/products-cli.ts` creates the 12 products from `DEFAULT_CATALOG` and prints the `DODO_PRODUCTS` value:

```sh
DODO_API_KEY=... DODO_MODE=test node packages/billing/src/dodo/products-cli.ts
```

It finds products by their metadata (`logbeam_plan`, `logbeam_interval`), so running it again creates only what is missing. It then adds any missing localized price (`src/dodo/local-prices.ts`). It never edits or archives a product or changes a price already set; a price or trial that differs from the catalog is reported as a warning (fix it in the Dodo dashboard, where a price change applies to new customers only).

On LogBeam Cloud the **Dodo setup** workflow (`.github/workflows/dodo-setup.yml`, run by hand) does the whole connection: it runs the script, then puts `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DODO_MODE`, `DODO_PRODUCTS` and `BILLING_PROVIDER=dodo` on the `logbeam-web` Worker. With "enforce limits" ticked it also sets `LOGBEAM_BILLING=1` on the collector. It reads the repository secrets `DODO_TEST_API_KEY` / `DODO_TEST_WEBHOOK_SECRET` (or the `LIVE` pair). The webhook endpoint (`https://<app>/api/billing/webhook`, all events) is created in the Dodo dashboard, because the API does not hand out its signing secret.

## Switching providers

`BILLING_PROVIDER` picks the provider that sells new plans. Any other provider whose settings are still on the Worker is retired, not ignored (`retiredProviders` in `createBillingService`): both post to the one webhook address and the one whose secret verifies a delivery handles it, and plan changes, cancelling and the portal go to the provider that sold each subscription. So a switch never strands a paying customer. A former customer of the retired provider checks out with the selling one, without a second trial.

The website names the seller from `SELLER` in `apps/web/lib/marketing/merchant.ts` (pricing, about, contact, Terms, Privacy, refunds). Those pages are built ahead of time, so change `SELLER` in the same pull request that moves sales.

