import type { SiteSignalRecord, SiteSignalStore } from "@logbeam/sites";
import { ACTIVITY_WINDOW_MS, DAY, QUIET_MS, REFUSAL_FRESH_MS, assessSite, canTellIfStopped } from "./assess";
import type { ActivitySource, HealthIncident, HealthProblem, IncidentStore, SiteActivity } from "./types";

/** A site as the job needs it. */
export interface HealthSite {
  id: string;
  domain: string;
  workspaceId: string;
  timezone: string;
}

/** What an email is about. */
export type HealthNotice =
  | { type: "problem"; site: HealthSite; problem: HealthProblem; at: Date }
  | { type: "recovered"; site: HealthSite; incident: HealthIncident; at: Date };

export interface HealthMonitorDeps {
  activity: ActivitySource;
  signals: Pick<SiteSignalStore, "listSince">;
  incidents: IncidentStore;
  /** Null for a deleted site: skipped (the database drops its rows with it). */
  site(siteId: string): Promise<HealthSite | null>;
  /** Sends one email to the site's owners and admins. Throws when it could not be sent. */
  notify(n: HealthNotice): Promise<void>;
  now?: () => Date;
  onError?: (err: unknown, siteId: string) => void;
}

export interface HealthRun {
  checked: number;
  opened: number;
  resolved: number;
  notified: number;
  failed: number;
}

/** At most one problem email a day per site, however often it breaks and recovers. */
export const NOTIFY_COOLDOWN_MS = DAY;

/**
 * One pass, every 10 minutes from /api/cron/site-health. Looks only at sites that have gone quiet, have fresh
 * refusals, or have an open incident, so a healthy site costs nothing beyond the one grouped activity read.
 *
 * - A live site with a problem gets an incident, and its owners and admins one email (claimed before sending, so
 *   overlapping runs never send twice; a failed send is released and tried on the next run).
 * - An incident closes once a visit is counted after it opened. Owners who got the problem email get a short
 *   "counting again" email. A "stopped" incident the rules no longer see closes quietly.
 * - Sites with no counted visit in the window are left alone: never-installed sites have the install check.
 */
export function createHealthMonitor(deps: HealthMonitorDeps) {
  const now = deps.now ?? (() => new Date());

  return {
    async run(): Promise<HealthRun> {
      const at = now();
      const result: HealthRun = { checked: 0, opened: 0, resolved: 0, notified: 0, failed: 0 };
      const [recent, fresh, open] = await Promise.all([
        deps.activity.recent(new Date(at.getTime() - ACTIVITY_WINDOW_MS), at),
        deps.signals.listSince(new Date(at.getTime() - REFUSAL_FRESH_MS)),
        deps.incidents.listOpen(),
      ]);
      const activity = new Map<string, SiteActivity>(recent.map((a) => [a.siteId, a]));
      const signals = new Map<string, SiteSignalRecord[]>();
      for (const s of fresh) signals.set(s.siteId, [...(signals.get(s.siteId) ?? []), s]);
      const incidents = new Map(open.map((i) => [i.siteId, i]));

      const candidates = new Set<string>(incidents.keys());
      for (const a of recent) if (at.getTime() - a.lastAt.getTime() >= QUIET_MS) candidates.add(a.siteId);
      for (const siteId of signals.keys()) if (activity.has(siteId)) candidates.add(siteId);

      for (const siteId of candidates) {
        result.checked++;
        try {
          const site = await deps.site(siteId);
          if (!site) continue;
          const act = activity.get(siteId);
          const incident = incidents.get(siteId);

          if (incident) {
            // Back to normal once a visit is counted after the incident opened.
            if (act && act.lastAt > incident.startedAt) {
              const closed = await deps.incidents.resolve(siteId, at);
              if (closed) {
                result.resolved++;
                if (closed.notifiedAt) await sendQuietly({ type: "recovered", site, incident: closed, at }, siteId);
              }
              continue;
            }
            const problem = act ? await assessSite(deps.activity, act, signals.get(siteId) ?? [], at) : null;
            // A "stopped" the rules no longer see (a quiet or new site, judged by older rules): a false alarm, so it
            // closes without a "counting again" email. A real stop only grows more certain as the silence goes on.
            if (!problem && act && incident.problem.kind === "stopped" && canTellIfStopped(act, at)) {
              if (await deps.incidents.resolve(siteId, at)) result.resolved++;
              continue;
            }
            // Still broken: keep what it says current (the cause can change), and email if that is still owed.
            if (problem) await deps.incidents.refresh(siteId, problem);
            await notifyOnce(site, problem ?? incident.problem, at, result);
            continue;
          }

          if (!act) continue;
          const problem = await assessSite(deps.activity, act, signals.get(siteId) ?? [], at);
          if (!problem) continue;
          if (await deps.incidents.open(siteId, problem, at)) result.opened++;
          await notifyOnce(site, problem, at, result);
        } catch (err) {
          result.failed++;
          deps.onError?.(err, siteId);
        }
      }
      return result;
    },
  };

  async function notifyOnce(site: HealthSite, problem: HealthProblem, at: Date, result: HealthRun) {
    const claim = await deps.incidents.claimNotify(site.id, at, new Date(at.getTime() - NOTIFY_COOLDOWN_MS));
    if (!claim) return;
    try {
      await deps.notify({ type: "problem", site, problem, at });
      result.notified++;
    } catch (err) {
      await deps.incidents.unclaimNotify(site.id, claim.previous);
      throw err;
    }
  }

  /** The recovery email is a courtesy: a failure is logged, never retried, and never reopens anything. */
  async function sendQuietly(n: HealthNotice, siteId: string) {
    try {
      await deps.notify(n);
    } catch (err) {
      deps.onError?.(err, siteId);
    }
  }
}
