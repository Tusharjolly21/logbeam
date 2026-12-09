# @logbeam/billing

Plans, subscriptions, Dodo Payments checkout and webhooks, and monthly event-limit enforcement for LogBeam Cloud.
Self-hosted builds skip all of it: create the service without a `provider` and do not pass `allowCollection` to the collector.

## Pieces

| Module | Role |
|---|---|
| `plans.ts` | Plan catalog (volume tiers). `DEFAULT_CATALOG` is the launch ladder from `docs/spec/v1.md`. Pass `free` to `createCatalog` to add a permanent free plan. |
| `subscription.ts` | Provider-neutral subscription state and `resolveEntitlement` (what a workspace may use now). |
| `usage.ts` | Soft limit: warn at 80%, over at 100%, block at 120%. Metering period is the UTC calendar month. |
| `service.ts` | `createBillingService`: trial start, checkout, webhook handling, status. |
| `quota.ts` | `createQuotaGate`: cached per-workspace allow/deny for the collector. Fails open. |
| `dodo/` | Dodo adapter: Standard Webhooks signature check (WebCrypto), checkout, change plan, cancel at period end, customer portal. |
| `postgres-store.ts` | `BillingStore` for `db/postgres/003_billing.sql` and `023_subscription_changes.sql` (pending cancellation, scheduled change). |
| `usage-alerts.ts` | `createUsageAlerts`: the 80% and 100% quota emails, each at most once per workspace and month. Ports: `UsageAlertStore`, `UsageAlertNotifier`. |
| `postgres-usage-alerts.ts` | `UsageAlertStore` for `db/postgres/012_usage_alerts.sql`, plus the list of workspaces a full run walks. |
| `clickhouse-usage.ts` | `UsageSource` counting `uniqExact(event_id)` over a workspace's sites. |

## Lifecycle

1. Workspace created: no plan yet (`entitlement.source` is `none`, so the collector accepts no events). `getStatus` reports `trialOfferDays` (14) while the workspace never had a provider subscription.
2. Customer picks a plan: `startCheckout(...)` returns the Dodo checkout URL. The customer enters a card there. A first subscription gets the free trial (`subscription_data.trial_period_days`, always sent explicitly, 0 when the trial was used): Dodo saves the card with a $0 authorization, reports the subscription `active`, and charges it automatically when the trial ends. The workspace id travels in checkout metadata.
   During the trial the subscription is `active` with `trialEndsAt` (Dodo `created_at` + `trial_period_days`) in the future, and `resolveEntitlement` reports source `trial` with the chosen plan's limits (`inCardTrial`). Cancelling then ends it at the trial end with no charge. A plan change during the trial applies at once with no charge and keeps the trial end (`prorated_immediately_keep_cycle`, which needs every product to carry the trial too). Old no-card `trialing` rows (before Dec 2026) keep working until they end; nothing creates new ones.
3. Dodo calls the webhook route: pass the raw body and headers to `handleWebhook`. Answer 401 for `invalid_signature`, 400 for other errors (Dodo retries), 200 otherwise.
4. Collector: `allowCollection: gate.allows`, where `gate = createQuotaGate({ workspaceOfSite, status: billing.getStatus })`. A blocked workspace gets 402 `plan_limit_reached`.

5. Plan changes (`changePlan`): an upgrade applies now and charges the prorated difference; a downgrade is scheduled for the renewal so the customer keeps what they paid for. Picking the current plan while a downgrade waits drops it (`cancelScheduledChange` does the same). A declined card leaves the plan unchanged. `setCancelAtPeriodEnd(id, true|false)` cancels at the end of the paid period or takes that back. `openPortal` returns a short-lived link to the provider's portal for the card and invoices, in any paid state. None of these write stored state: the provider's webhook that follows is the only writer, so a request the provider later reverses never shows as applied.

6. Quota emails: `alerts.checkWorkspace(id, status?)` after a dashboard load and `alerts.run()` hourly. A workspace gets the 80% email from the warning level and the 100% email from the limit; one that jumps past 100% gets only the 100% one. Claims are recorded before sending and released if sending fails, so the next check retries. Workspaces without a plan (limit 0) get nothing.

Webhook handling is idempotent and ordered: state only moves forward by event time, and events for an older Dodo subscription cannot overwrite the one the workspace is paying for.

## Configuration (Cloud)

| Env | Meaning |
|---|---|
| `DODO_API_KEY` | Secret API key (test or live). Server only. |
| `DODO_WEBHOOK_SECRET` | `whsec_...` signing secret of the webhook endpoint. |
| `DODO_MODE` | `test` or `live`. |
| `DODO_PRODUCTS` | JSON array mapping Dodo products to plans: `[{"productId":"pdt_...","planId":"1m","interval":"month"}, ...]`. Parse with `parseDodoProducts`. |

Create one Dodo subscription product per plan and interval (12 for the launch ladder), priced to match the catalog, each with the catalog's trial days on its price.

### Creating the products

Don't make them by hand. `src/dodo/products-cli.ts` creates the 12 products from `DEFAULT_CATALOG` and prints the `DODO_PRODUCTS` value:

```sh
DODO_API_KEY=... DODO_MODE=test node packages/billing/src/dodo/products-cli.ts
```

It finds products by their metadata (`logbeam_plan`, `logbeam_interval`), so running it again creates only what is missing. It never edits or archives a product; a price or trial that differs from the catalog is reported as a warning (fix it in the Dodo dashboard, where a price change applies to new customers only).

On LogBeam Cloud the **Dodo setup** workflow (`.github/workflows/dodo-setup.yml`, run by hand) does the whole connection: it runs the script, then puts `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DODO_MODE` and `DODO_PRODUCTS` on the `logbeam-web` Worker. With "enforce limits" ticked it also sets `LOGBEAM_BILLING=1` on the collector. It reads the repository secrets `DODO_TEST_API_KEY` / `DODO_TEST_WEBHOOK_SECRET` (or the `LIVE` pair). The webhook endpoint (`https://<app>/api/billing/webhook`, all events) is created in the Dodo dashboard, because the API does not hand out its signing secret.
