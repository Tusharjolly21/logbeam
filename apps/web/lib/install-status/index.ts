import { withPublicDemo } from "../demo/public-demo";
import { fastClickHouseClient } from "../realtime";
import { demoLiveEvents } from "../realtime/demo";
import { ClickHouseEventPresence } from "./clickhouse";
import { MemoryEventPresence } from "./memory";
import { toInstallStatus } from "./status";
import type { EventPresenceSource, FeatureSignal, InstallStatus } from "./types";

export type { EventPresenceSource, FeatureSignal, InstallState, InstallStatus } from "./types";

let source: EventPresenceSource | null = null;

/** Same store selection as the realtime view: ClickHouse when CLICKHOUSE_URL is set, live sample data when LOGBEAM_DEMO_DATA=1. */
export function getEventPresenceSource(env: NodeJS.ProcessEnv = process.env): EventPresenceSource {
  if (source) return source;
  if (env.CLICKHOUSE_URL) source = withPublicDemo<EventPresenceSource>(new ClickHouseEventPresence(fastClickHouseClient(env)), () => new MemoryEventPresence((siteId) => demoLiveEvents(siteId, new Date())), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") source = new MemoryEventPresence((siteId) => demoLiveEvents(siteId, new Date()));
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}

/**
 * For server-rendered pages: the site's install status, or null if the store cannot be reached.
 * A page must still render when analytics storage is down, so this never throws.
 */
export async function readInstallStatus(siteId: string, now = new Date()): Promise<InstallStatus | null> {
  try {
    return toInstallStatus(await getEventPresenceSource().lastEventAt(siteId), now);
  } catch (e) {
    console.error("install status read failed", e);
    return null;
  }
}

/**
 * When a feature last sent data, for a report that is empty in the period on screen: a date means it is set up and
 * just quiet, null means it never sent anything (show its setup steps), undefined means storage could not say.
 * Never throws, like readInstallStatus.
 */
export async function readLastSeen(siteId: string, signal: FeatureSignal): Promise<Date | null | undefined> {
  try {
    return await getEventPresenceSource().lastSeen(siteId, signal);
  } catch (e) {
    console.error("feature presence read failed", e);
    return undefined;
  }
}

/** When LogBeam counted the site's first visit, or null before it. Undefined when storage could not say; never throws. */
export async function readFirstEventAt(siteId: string): Promise<Date | null | undefined> {
  try {
    return await getEventPresenceSource().firstEventAt(siteId);
  } catch (e) {
    console.error("first event read failed", e);
    return undefined;
  }
}
