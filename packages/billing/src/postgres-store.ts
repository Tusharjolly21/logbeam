import type { BillingInterval } from "./plans";
import type { BillingStore } from "./ports";
import type { Subscription, SubscriptionStatus } from "./subscription";

/** The slice of pg.Pool / pg.Client the adapter needs, so the package has no hard dependency on `pg`. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[]; rowCount?: number | null }>;
}

const COLUMNS = `workspace_id, plan_id, billing_interval, status, provider, provider_subscription_id,
  provider_customer_id, trial_ends_at, current_period_end, last_event_at,
  cancel_at_period_end, scheduled_plan_id, scheduled_interval, scheduled_change_at`;

const toSub = (r: Record<string, any>): Subscription => ({
  workspaceId: r.workspace_id,
  planId: r.plan_id,
  interval: r.billing_interval as BillingInterval,
  status: r.status as SubscriptionStatus,
  provider: r.provider,
  providerSubscriptionId: r.provider_subscription_id,
  providerCustomerId: r.provider_customer_id,
  trialEndsAt: r.trial_ends_at,
  currentPeriodEnd: r.current_period_end,
  cancelAtPeriodEnd: r.cancel_at_period_end === true,
  scheduledChange: r.scheduled_plan_id
    ? { planId: r.scheduled_plan_id, interval: r.scheduled_interval as BillingInterval, effectiveAt: r.scheduled_change_at }
    : null,
  lastEventAt: r.last_event_at,
});

const params = (s: Subscription) => [
  s.workspaceId, s.planId, s.interval, s.status, s.provider, s.providerSubscriptionId,
  s.providerCustomerId, s.trialEndsAt, s.currentPeriodEnd, s.lastEventAt,
  s.cancelAtPeriodEnd, s.scheduledChange?.planId ?? null, s.scheduledChange?.interval ?? null, s.scheduledChange?.effectiveAt ?? null,
];

const VALUES = "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)";

/** Postgres adapter for db/postgres/003_billing.sql and 023_subscription_changes.sql. */
export function createPostgresBillingStore(db: Queryable): BillingStore {
  return {
    async getSubscription(workspaceId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM subscriptions WHERE workspace_id = $1`, [workspaceId]);
      return rows[0] ? toSub(rows[0]) : null;
    },

    async findByProviderSubscriptionId(provider, id) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM subscriptions WHERE provider = $1 AND provider_subscription_id = $2`,
        [provider, id],
      );
      return rows[0] ? toSub(rows[0]) : null;
    },

    async insertIfAbsent(sub) {
      const { rows } = await db.query(
        `INSERT INTO subscriptions (${COLUMNS}) ${VALUES} ON CONFLICT (workspace_id) DO NOTHING RETURNING workspace_id`,
        params(sub),
      );
      return rows.length === 1;
    },

    // The WHERE on the conflict update makes the "newer wins" check atomic, so concurrent deliveries cannot race.
    async saveIfNewer(sub) {
      const { rows } = await db.query(
        `INSERT INTO subscriptions (${COLUMNS}) ${VALUES}
         ON CONFLICT (workspace_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           billing_interval = EXCLUDED.billing_interval,
           status = EXCLUDED.status,
           provider = EXCLUDED.provider,
           provider_subscription_id = EXCLUDED.provider_subscription_id,
           provider_customer_id = EXCLUDED.provider_customer_id,
           trial_ends_at = EXCLUDED.trial_ends_at,
           current_period_end = EXCLUDED.current_period_end,
           last_event_at = EXCLUDED.last_event_at,
           cancel_at_period_end = EXCLUDED.cancel_at_period_end,
           scheduled_plan_id = EXCLUDED.scheduled_plan_id,
           scheduled_interval = EXCLUDED.scheduled_interval,
           scheduled_change_at = EXCLUDED.scheduled_change_at,
           updated_at = now()
         WHERE subscriptions.last_event_at <= EXCLUDED.last_event_at
         RETURNING workspace_id`,
        params(sub),
      );
      return rows.length === 1;
    },

    async markEventProcessed(provider, eventId) {
      const { rows } = await db.query(
        "INSERT INTO billing_events (provider, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING event_id",
        [provider, eventId],
      );
      return rows.length === 1;
    },
  };
}
