import type { Role } from "@logbeam/auth";
import type { BillingInterval, SubscriptionStatus } from "@logbeam/billing";
import type {
  AccountRecord,
  AdminReader,
  IncidentRecord,
  JobTraces,
  PlanRecord,
  SignalRecord,
  SiteRecord,
  SubscriptionRecord,
  WaitlistRecord,
} from "./types";

interface Queryable {
  query(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
}

/** Enough for years of sign-ups; the page is never a way to read an unbounded table into memory. */
export const MAX_ROWS = 10_000;
/** Site domains read per account, for the icons and the CSV. */
const MAX_DOMAINS = 50;

/**
 * Each person's own workspace: the one they own, else the first they joined (an invited teammate). The month of
 * workspace_usage is the UTC calendar month, the same one billing meters.
 */
export const ACCOUNTS_SQL = `
WITH home AS (
  SELECT DISTINCT ON (m.user_id) m.user_id, w.id, w.name, m.role
  FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
  ORDER BY m.user_id, (m.role = 'owner') DESC, m.created_at ASC, w.created_at ASC
)
SELECT u.id, u.email, u.name, u.created_at, u.email_verified_at,
       (SELECT max(s.created_at) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > $1) AS last_sign_in_at,
       (SELECT count(*)::int FROM memberships m WHERE m.user_id = u.id) AS workspace_count,
       home.id AS workspace_id, home.name AS workspace_name, home.role AS workspace_role,
       (SELECT count(*)::int FROM sites st WHERE st.workspace_id = home.id) AS site_count,
       (SELECT coalesce(array_agg(d.domain ORDER BY d.created_at), '{}')
          FROM (SELECT domain, created_at FROM sites st WHERE st.workspace_id = home.id ORDER BY created_at LIMIT ${MAX_DOMAINS}) d) AS site_domains,
       sub.plan_id, sub.billing_interval, sub.status, sub.provider, sub.trial_ends_at, sub.current_period_end, sub.cancel_at_period_end,
       wu.events AS events_this_month
FROM users u
LEFT JOIN home ON home.user_id = u.id
LEFT JOIN subscriptions sub ON sub.workspace_id = home.id
LEFT JOIN workspace_usage wu ON wu.workspace_id = home.id AND wu.period_start = date_trunc('month', $1 AT TIME ZONE 'UTC')::date
ORDER BY u.created_at DESC
LIMIT ${MAX_ROWS}`;

export const WAITLIST_SQL = `
SELECT w.email, w.source, w.created_at, u.created_at AS signed_up_at
FROM waitlist_entries w
LEFT JOIN users u ON lower(u.email) = w.email
ORDER BY w.created_at DESC
LIMIT ${MAX_ROWS}`;

export const SUBSCRIPTIONS_SQL = `
SELECT s.workspace_id, w.name AS workspace_name, s.plan_id, s.billing_interval, s.status, s.provider, s.trial_ends_at,
       s.current_period_end, s.cancel_at_period_end, s.last_event_at, o.id AS owner_id, o.email AS owner_email, o.name AS owner_name
FROM subscriptions s
JOIN workspaces w ON w.id = s.workspace_id
LEFT JOIN LATERAL (
  SELECT u.id, u.email, u.name FROM memberships m JOIN users u ON u.id = m.user_id
  WHERE m.workspace_id = s.workspace_id AND m.role = 'owner' LIMIT 1
) o ON true
ORDER BY s.last_event_at DESC
LIMIT ${MAX_ROWS}`;

export const SITES_SQL = `
SELECT s.id, s.domain, s.name, s.mode, s.created_at, s.workspace_id, w.name AS workspace_name, o.id AS owner_id, o.email AS owner_email
FROM sites s
JOIN workspaces w ON w.id = s.workspace_id
LEFT JOIN LATERAL (
  SELECT u.id, u.email FROM memberships m JOIN users u ON u.id = m.user_id
  WHERE m.workspace_id = s.workspace_id AND m.role = 'owner' LIMIT 1
) o ON true
ORDER BY s.created_at DESC
LIMIT ${MAX_ROWS}`;

const SITE_OWNER = `
JOIN sites s ON s.id = x.site_id
JOIN workspaces w ON w.id = s.workspace_id
LEFT JOIN LATERAL (
  SELECT u.id, u.email FROM memberships m JOIN users u ON u.id = m.user_id
  WHERE m.workspace_id = s.workspace_id AND m.role = 'owner' LIMIT 1
) o ON true`;

/** Open problems first, then the ones fixed since $1; newest first in each. */
export const INCIDENTS_SQL = `
SELECT x.*, s.domain, w.name AS workspace_name, o.id AS owner_id, o.email AS owner_email
FROM site_health_incidents x ${SITE_OWNER}
WHERE x.resolved_at IS NULL OR x.resolved_at >= $1
ORDER BY (x.resolved_at IS NULL) DESC, x.started_at DESC
LIMIT 500`;

export const SIGNALS_SQL = `
SELECT x.*, s.domain, o.id AS owner_id, o.email AS owner_email
FROM site_signals x ${SITE_OWNER}
WHERE x.last_seen_at >= $1
ORDER BY x.last_seen_at DESC
LIMIT 1000`;

export const JOBS_SQL = `
SELECT
  (SELECT max(counted_at) FROM workspace_usage) AS usage_counted_at,
  (SELECT max(sent_at) FROM email_report_sends) AS report_sent_at,
  (SELECT count(*) FROM email_report_sends WHERE sent_at >= $1) AS reports_last_week,
  (SELECT max(sent_at) FROM usage_alerts) AS usage_alert_at,
  (SELECT max(last_fired_at) FROM site_alerts) AS traffic_alert_at,
  (SELECT max(last_notified_at) FROM site_health_incidents) AS health_email_at,
  (SELECT count(*) FROM site_warehouse_exports) AS exports_total,
  (SELECT count(*) FROM site_warehouse_exports WHERE last_error IS NOT NULL) AS exports_failing,
  (SELECT max(last_run_at) FROM site_warehouse_exports) AS exports_last_run`;

const date = (v: unknown): Date | null =>
  v === null || v === undefined
    ? null
    : v instanceof Date
      ? v
      : new Date(String(v));
const num = (v: unknown): number | null =>
  v === null || v === undefined ? null : Number(v);

const ownerOf = (r: Record<string, unknown>) =>
  r.owner_id ? { id: String(r.owner_id), email: String(r.owner_email) } : null;

function planOf(row: Record<string, unknown>): PlanRecord | null {
  if (row.plan_id === null || row.plan_id === undefined) return null;
  return {
    planId: String(row.plan_id),
    interval: row.billing_interval as BillingInterval,
    status: row.status as SubscriptionStatus,
    provider: (row.provider as string | null) ?? null,
    trialEndsAt: date(row.trial_ends_at),
    currentPeriodEnd: date(row.current_period_end),
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
  };
}

export function accountFromRow(row: Record<string, unknown>): AccountRecord {
  return {
    userId: String(row.id),
    email: String(row.email),
    name: (row.name as string | null) ?? null,
    createdAt: date(row.created_at)!,
    emailVerifiedAt: date(row.email_verified_at),
    lastSignInAt: date(row.last_sign_in_at),
    workspaceCount: num(row.workspace_count) ?? 0,
    workspace: row.workspace_id
      ? {
          id: String(row.workspace_id),
          name: String(row.workspace_name),
          role: row.workspace_role as Role,
        }
      : null,
    siteDomains: Array.isArray(row.site_domains)
      ? row.site_domains.map(String)
      : [],
    siteCount: num(row.site_count) ?? 0,
    plan: planOf(row),
    eventsThisMonth: num(row.events_this_month),
  };
}

/** The admin area's reads, straight from Postgres. Only SELECTs. */
export class PostgresAdminReader implements AdminReader {
  constructor(private readonly db: Queryable) {}

  async accounts(now: Date): Promise<AccountRecord[]> {
    const { rows } = await this.db.query(ACCOUNTS_SQL, [now]);
    return rows.map(accountFromRow);
  }

  async waitlist(): Promise<WaitlistRecord[]> {
    const { rows } = await this.db.query(WAITLIST_SQL);
    return rows.map((r) => ({
      email: String(r.email),
      source: String(r.source ?? ""),
      createdAt: date(r.created_at)!,
      signedUpAt: date(r.signed_up_at),
    }));
  }

  async subscriptions(): Promise<SubscriptionRecord[]> {
    const { rows } = await this.db.query(SUBSCRIPTIONS_SQL);
    return rows.map((r) => ({
      workspaceId: String(r.workspace_id),
      workspaceName: String(r.workspace_name),
      owner: r.owner_id ? { id: String(r.owner_id), email: String(r.owner_email), name: (r.owner_name as string | null) ?? null } : null,
      plan: planOf(r)!,
      lastEventAt: date(r.last_event_at)!,
    }));
  }

  async sites(): Promise<SiteRecord[]> {
    const { rows } = await this.db.query(SITES_SQL);
    return rows.map((r) => ({
      id: String(r.id),
      domain: String(r.domain),
      name: String(r.name),
      mode: r.mode === "product" ? "product" : "private",
      createdAt: date(r.created_at)!,
      workspaceId: String(r.workspace_id),
      workspaceName: String(r.workspace_name),
      owner: r.owner_id ? { id: String(r.owner_id), email: String(r.owner_email) } : null,
    }));
  }

  async incidents(since: Date): Promise<IncidentRecord[]> {
    const { rows } = await this.db.query(INCIDENTS_SQL, [since]);
    return rows.map((r) => ({
      siteId: String(r.site_id),
      domain: String(r.domain),
      workspaceName: String(r.workspace_name),
      owner: ownerOf(r),
      kind: r.kind === "refused" ? "refused" : "stopped",
      reason: String(r.reason ?? ""),
      detail: String(r.detail ?? ""),
      lastEventAt: date(r.last_event_at),
      usualPerHour: num(r.usual_per_hour),
      startedAt: date(r.started_at)!,
      notifiedAt: date(r.notified_at),
      resolvedAt: date(r.resolved_at),
    }));
  }

  async signals(since: Date): Promise<SignalRecord[]> {
    const { rows } = await this.db.query(SIGNALS_SQL, [since]);
    return rows.map((r) => ({
      siteId: String(r.site_id),
      domain: String(r.domain),
      owner: ownerOf(r),
      signal: String(r.signal),
      detail: String(r.detail ?? ""),
      firstSeenAt: date(r.first_seen_at)!,
      lastSeenAt: date(r.last_seen_at)!,
      seen: num(r.seen) ?? 0,
    }));
  }

  async jobs(now: Date): Promise<JobTraces> {
    const { rows } = await this.db.query(JOBS_SQL, [new Date(now.getTime() - 7 * 86_400_000)]);
    const r = rows[0] ?? {};
    return {
      usageCountedAt: date(r.usage_counted_at),
      reportSentAt: date(r.report_sent_at),
      reportsLastWeek: num(r.reports_last_week) ?? 0,
      usageAlertAt: date(r.usage_alert_at),
      trafficAlertAt: date(r.traffic_alert_at),
      healthEmailAt: date(r.health_email_at),
      exports: { total: num(r.exports_total) ?? 0, failing: num(r.exports_failing) ?? 0, lastRunAt: date(r.exports_last_run) },
    };
  }
}
