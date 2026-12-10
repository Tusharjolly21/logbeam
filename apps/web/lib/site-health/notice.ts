import { installSnippet, type SiteSignalRecord } from "@logbeam/sites";
import { currentRefusals, tagNeedsIds } from "./assess";
import { problemText, refusalText, tagIdsText, type HealthText } from "./text";
import type { HealthIncident } from "./types";

/**
 * What the dashboard says about a site's tag, most urgent first. `key` names the problem itself: closing a notice hides
 * it until the key changes (a new incident, another refused origin), see dismiss.ts.
 */
export type SiteHealthNotice = { key: string } & (
  | ({ tone: "critical" } & HealthText)
  | ({ tone: "warning" } & HealthText)
  | ({ tone: "info"; tag: string } & HealthText)
);

export interface HealthSiteInfo {
  id: string;
  domain: string;
  timezone: string;
  mode: string;
  publicKey: string;
}

/**
 * 1. An open incident: the job found the site stopped, or its visits refused.
 * 2. Visits refused in the last hour with nothing counted since: shown at once, before the job runs, and also for a
 *    site that was never counted (a wrong origin is the usual install mistake).
 * 3. A Product mode site whose tag sends no ids.
 */
export function chooseNotice(input: {
  site: HealthSiteInfo;
  incident: HealthIncident | null;
  signals: readonly SiteSignalRecord[];
  /** The last counted visit; only needed when there are fresh refusals. */
  lastEventAt: Date | null;
  now: Date;
}): SiteHealthNotice | null {
  const { site, incident, signals, lastEventAt, now } = input;
  if (incident && !incident.resolvedAt) return { tone: "critical", key: `incident:${incident.startedAt.toISOString()}`, ...problemText(incident.problem, site) };
  const [refusal] = currentRefusals(signals, lastEventAt, now);
  if (refusal) {
    const r = refusalText(refusal.signal, refusal.detail, site.domain, site.id);
    return { tone: "warning", key: `refused:${refusal.signal}:${refusal.detail}`, title: r.headline, body: r.body, fix: r.fix, action: r.action };
  }
  if (tagNeedsIds(site.mode, signals, now)) {
    const since = signals.find((s) => s.signal === "ids_missing")?.firstSeenAt.toISOString() ?? "";
    return { tone: "info", key: `tag-ids:${since}`, ...tagIdsText(site.id, installSnippet({ publicKey: site.publicKey, mode: "product" })) };
  }
  return null;
}
