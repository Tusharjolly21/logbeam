import { isRefusalSignal } from "@logbeam/sites";
import type { Db } from "../db";
import type { HealthIncident, HealthProblem, IncidentStore } from "./types";

const COLS = "site_id, kind, reason, detail, last_event_at, usual_per_hour, started_at, notified_at, resolved_at, last_notified_at";
const date = (v: unknown) => (v ? new Date(v as string) : null);

function toProblem(r: Record<string, any>): HealthProblem {
  if (r.kind === "refused" && isRefusalSignal(r.reason)) return { kind: "refused", reason: r.reason, detail: r.detail, lastEventAt: date(r.last_event_at) };
  return { kind: "stopped", lastEventAt: date(r.last_event_at) ?? new Date(r.started_at), usualPerHour: Number(r.usual_per_hour ?? 0) };
}

const toIncident = (r: Record<string, any>): HealthIncident => ({
  siteId: r.site_id,
  problem: toProblem(r),
  startedAt: new Date(r.started_at),
  notifiedAt: date(r.notified_at),
  resolvedAt: date(r.resolved_at),
  lastNotifiedAt: date(r.last_notified_at),
});

/** The columns a problem is stored in: kind, reason, detail, last_event_at, usual_per_hour. */
function columns(p: HealthProblem): [string, string, string, Date | null, number | null] {
  return p.kind === "refused" ? ["refused", p.reason, p.detail, p.lastEventAt, null] : ["stopped", "", "", p.lastEventAt, p.usualPerHour];
}

/** Table site_health_incidents (db/postgres/034_site_health.sql). Every statement is parameterized. */
export function createPostgresIncidentStore(db: Pick<Db, "query">): IncidentStore {
  return {
    async get(siteId) {
      const { rows } = await db.query(`SELECT ${COLS} FROM site_health_incidents WHERE site_id = $1`, [siteId]);
      return rows[0] ? toIncident(rows[0]) : null;
    },
    async listOpen() {
      const { rows } = await db.query(`SELECT ${COLS} FROM site_health_incidents WHERE resolved_at IS NULL ORDER BY started_at`);
      return rows.map(toIncident);
    },
    // A new incident replaces the site's last, closed one, keeping when the site last emailed.
    async open(siteId, problem, at) {
      const { rows } = await db.query(
        `INSERT INTO site_health_incidents (site_id, kind, reason, detail, last_event_at, usual_per_hour, started_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (site_id) DO UPDATE SET
           kind = EXCLUDED.kind, reason = EXCLUDED.reason, detail = EXCLUDED.detail, last_event_at = EXCLUDED.last_event_at,
           usual_per_hour = EXCLUDED.usual_per_hour, started_at = EXCLUDED.started_at, notified_at = NULL, resolved_at = NULL
         WHERE site_health_incidents.resolved_at IS NOT NULL
         RETURNING site_id`,
        [siteId, ...columns(problem), at],
      );
      return rows.length === 1;
    },
    async refresh(siteId, problem) {
      await db.query(
        `UPDATE site_health_incidents SET kind = $2, reason = $3, detail = $4, last_event_at = $5, usual_per_hour = $6
         WHERE site_id = $1 AND resolved_at IS NULL`,
        [siteId, ...columns(problem)],
      );
    },
    async claimNotify(siteId, at, cooldownSince) {
      // The old value comes back from the same statement, through a self-join on the locked row.
      const { rows } = await db.query(
        `UPDATE site_health_incidents i SET notified_at = $2, last_notified_at = $2
         FROM site_health_incidents old
         WHERE i.site_id = $1 AND old.site_id = i.site_id AND i.resolved_at IS NULL AND i.notified_at IS NULL
           AND (i.last_notified_at IS NULL OR i.last_notified_at < $3)
         RETURNING old.last_notified_at AS previous`,
        [siteId, at, cooldownSince],
      );
      return rows[0] ? { previous: date(rows[0].previous) } : undefined;
    },
    async unclaimNotify(siteId, previous) {
      await db.query(`UPDATE site_health_incidents SET notified_at = NULL, last_notified_at = $2 WHERE site_id = $1 AND resolved_at IS NULL`, [siteId, previous]);
    },
    async resolve(siteId, at) {
      const { rows } = await db.query(
        `UPDATE site_health_incidents SET resolved_at = $2 WHERE site_id = $1 AND resolved_at IS NULL RETURNING ${COLS}`,
        [siteId, at],
      );
      return rows[0] ? { ...toIncident(rows[0]), resolvedAt: null } : null;
    },
  };
}

/** The same rules in memory, for tests and demo mode. */
export function createMemoryIncidentStore(): IncidentStore {
  const rows = new Map<string, HealthIncident>();
  const copy = (i: HealthIncident): HealthIncident => ({ ...i, problem: { ...i.problem } });
  return {
    async get(siteId) {
      const i = rows.get(siteId);
      return i ? copy(i) : null;
    },
    async listOpen() {
      return [...rows.values()].filter((i) => !i.resolvedAt).sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime()).map(copy);
    },
    async open(siteId, problem, at) {
      const old = rows.get(siteId);
      if (old && !old.resolvedAt) return false;
      rows.set(siteId, { siteId, problem: { ...problem }, startedAt: at, notifiedAt: null, resolvedAt: null, lastNotifiedAt: old?.lastNotifiedAt ?? null });
      return true;
    },
    async refresh(siteId, problem) {
      const i = rows.get(siteId);
      if (i && !i.resolvedAt) i.problem = { ...problem };
    },
    async claimNotify(siteId, at, cooldownSince) {
      const i = rows.get(siteId);
      if (!i || i.resolvedAt || i.notifiedAt) return undefined;
      if (i.lastNotifiedAt && i.lastNotifiedAt >= cooldownSince) return undefined;
      const previous = i.lastNotifiedAt;
      i.notifiedAt = at;
      i.lastNotifiedAt = at;
      return { previous };
    },
    async unclaimNotify(siteId, previous) {
      const i = rows.get(siteId);
      if (i && !i.resolvedAt) {
        i.notifiedAt = null;
        i.lastNotifiedAt = previous;
      }
    },
    async resolve(siteId, at) {
      const i = rows.get(siteId);
      if (!i || i.resolvedAt) return null;
      const before = copy(i);
      i.resolvedAt = at;
      return before;
    },
  };
}
