// ../billing/src/complimentary-cli.ts
import pg from "pg";

// ../billing/src/plans.ts
var CatalogError = class extends Error {
};
function createCatalog(input) {
  const all = input.free ? [...input.plans, input.free] : input.plans;
  if (input.plans.length === 0) throw new CatalogError("catalog needs at least one paid plan");
  const ids = /* @__PURE__ */ new Set();
  for (const p of all) {
    if (!/^[a-z0-9_-]+$/.test(p.id)) throw new CatalogError(`invalid plan id "${p.id}"`);
    if (ids.has(p.id)) throw new CatalogError(`duplicate plan id "${p.id}"`);
    ids.add(p.id);
    for (const n of [p.monthlyEvents, p.sites, p.seats, p.retentionMonths, p.priceCents.month, p.priceCents.year]) {
      if (!Number.isInteger(n) || n < 0) throw new CatalogError(`plan "${p.id}" has a non-integer or negative limit or price`);
    }
  }
  for (let i = 1; i < input.plans.length; i++) {
    if (input.plans[i].monthlyEvents <= input.plans[i - 1].monthlyEvents) throw new CatalogError("paid plans must be ordered by increasing monthlyEvents");
  }
  if (!Number.isInteger(input.trial.days) || input.trial.days < 0) throw new CatalogError("trial days must be a non-negative integer");
  return Object.freeze({ plans: Object.freeze([...input.plans]), trial: Object.freeze({ days: input.trial.days }), ...input.free ? { free: input.free } : {} });
}
function findPlan(catalog, id) {
  return catalog.plans.find((p) => p.id === id) ?? (catalog.free?.id === id ? catalog.free : void 0);
}
var tier = (id, name, monthlyEvents, month, sites, seats, retentionMonths) => ({
  id,
  name,
  monthlyEvents,
  sites,
  seats,
  retentionMonths,
  priceCents: { month, year: month * 10 }
});
var DEFAULT_CATALOG = createCatalog({
  plans: [
    tier("300k", "300K", 3e5, 900, 5, 1, 12),
    tier("1m", "1M", 1e6, 1500, 5, 1, 12),
    tier("2m", "2M", 2e6, 2900, 20, 10, 24),
    tier("5m", "5M", 5e6, 4900, 20, 10, 24),
    tier("10m", "10M", 1e7, 7900, 50, 30, 48),
    tier("20m", "20M", 2e7, 14900, 50, 30, 48)
  ],
  trial: { days: 14 }
});

// ../billing/src/postgres-store.ts
var COLUMNS = `workspace_id, plan_id, billing_interval, status, provider, provider_subscription_id,
  provider_customer_id, trial_ends_at, current_period_end, last_event_at,
  cancel_at_period_end, scheduled_plan_id, scheduled_interval, scheduled_change_at`;
var toSub = (r) => ({
  workspaceId: r.workspace_id,
  planId: r.plan_id,
  interval: r.billing_interval,
  status: r.status,
  provider: r.provider,
  providerSubscriptionId: r.provider_subscription_id,
  providerCustomerId: r.provider_customer_id,
  trialEndsAt: r.trial_ends_at,
  currentPeriodEnd: r.current_period_end,
  cancelAtPeriodEnd: r.cancel_at_period_end === true,
  scheduledChange: r.scheduled_plan_id ? { planId: r.scheduled_plan_id, interval: r.scheduled_interval, effectiveAt: r.scheduled_change_at } : null,
  lastEventAt: r.last_event_at
});
var params = (s) => [
  s.workspaceId,
  s.planId,
  s.interval,
  s.status,
  s.provider,
  s.providerSubscriptionId,
  s.providerCustomerId,
  s.trialEndsAt,
  s.currentPeriodEnd,
  s.lastEventAt,
  s.cancelAtPeriodEnd,
  s.scheduledChange?.planId ?? null,
  s.scheduledChange?.interval ?? null,
  s.scheduledChange?.effectiveAt ?? null
];
var VALUES = "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)";
function createPostgresBillingStore(db) {
  return {
    async getSubscription(workspaceId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM subscriptions WHERE workspace_id = $1`, [workspaceId]);
      return rows[0] ? toSub(rows[0]) : null;
    },
    async findByProviderSubscriptionId(provider, id) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM subscriptions WHERE provider = $1 AND provider_subscription_id = $2`,
        [provider, id]
      );
      return rows[0] ? toSub(rows[0]) : null;
    },
    async insertIfAbsent(sub) {
      const { rows } = await db.query(
        `INSERT INTO subscriptions (${COLUMNS}) ${VALUES} ON CONFLICT (workspace_id) DO NOTHING RETURNING workspace_id`,
        params(sub)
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
        params(sub)
      );
      return rows.length === 1;
    },
    async markEventProcessed(provider, eventId) {
      const { rows } = await db.query(
        "INSERT INTO billing_events (provider, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING event_id",
        [provider, eventId]
      );
      return rows.length === 1;
    }
  };
}

// ../billing/src/subscription.ts
var COMPLIMENTARY_PROVIDER = "logbeam";
function isComplimentary(sub) {
  return sub?.provider === COMPLIMENTARY_PROVIDER;
}
function complimentarySubscription(workspaceId, planId2, now) {
  return {
    workspaceId,
    planId: planId2,
    interval: "year",
    status: "active",
    provider: COMPLIMENTARY_PROVIDER,
    providerSubscriptionId: `comp_${workspaceId}`,
    providerCustomerId: null,
    trialEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    scheduledChange: null,
    lastEventAt: now
  };
}
function stillBilling(sub) {
  return !!sub && sub.provider !== null && !isComplimentary(sub) && (sub.status === "active" || sub.status === "past_due" || sub.status === "on_hold");
}

// ../billing/src/complimentary.ts
var GrantError = class extends Error {
};
async function grantComplimentaryPlan(db, input) {
  if (!findPlan(input.catalog, input.planId)) throw new GrantError(`There is no plan "${input.planId}". Plans: ${input.catalog.plans.map((p) => p.id).join(", ")}.`);
  const { rows } = await db.query(
    `SELECT w.id, w.name FROM users u
       JOIN memberships m ON m.user_id = u.id AND m.role = 'owner'
       JOIN workspaces w ON w.id = m.workspace_id
      WHERE lower(u.email) = lower($1)
      ORDER BY w.created_at`,
    [input.email.trim()]
  );
  if (rows.length === 0) throw new GrantError(`No workspace is owned by ${input.email.trim()}. Use the address you sign in to LogBeam with.`);
  const store = createPostgresBillingStore(db);
  const now = input.now ?? /* @__PURE__ */ new Date();
  const results = [];
  for (const r of rows) {
    const workspaceId = String(r.id);
    const current = await store.getSubscription(workspaceId);
    let outcome;
    if (stillBilling(current)) outcome = "kept_paid";
    else if (isComplimentary(current) && current.planId === input.planId && current.status === "active") outcome = "unchanged";
    else {
      const at = current && current.lastEventAt >= now ? new Date(current.lastEventAt.getTime() + 1) : now;
      await store.saveIfNewer(complimentarySubscription(workspaceId, input.planId, at));
      outcome = "granted";
    }
    results.push({ workspaceId, workspaceName: String(r.name), outcome });
  }
  return results;
}

// ../billing/src/complimentary-cli.ts
var url = process.env.DATABASE_URL?.trim();
var email = process.env.GRANT_EMAIL?.trim();
var planId = process.env.GRANT_PLAN?.trim() || DEFAULT_CATALOG.plans.at(-1).id;
if (!url || !email) {
  console.error("Set DATABASE_URL (the Postgres direct address) and GRANT_EMAIL (the owner's sign-in address).");
  process.exit(2);
}
var client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const results = await grantComplimentaryPlan(client, { email, planId, catalog: DEFAULT_CATALOG });
  const words = { granted: "now has the free plan", unchanged: "already had the free plan", kept_paid: "pays through Dodo, left as it is" };
  for (const r of results) console.log(`${r.workspaceName}: ${words[r.outcome]} (${planId})`);
} catch (e) {
  console.error(e instanceof GrantError ? e.message : e);
  process.exitCode = 1;
} finally {
  await client.end();
}
