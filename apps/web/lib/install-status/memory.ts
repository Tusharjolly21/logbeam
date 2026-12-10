import { matchesSignal } from "./signals";
import type { EventPresenceSource, FeatureSignal } from "./types";

/** Columns the presence check reads. A subset of the ClickHouse events table. */
export interface PresenceStoredEvent {
  site_id: string;
  ts: string;
  type: string;
  /** Event name; only custom events need it. */
  name?: string;
}

/** In-memory implementation with the same rules as ClickHouseEventPresence. Used by tests and demo mode. */
export class MemoryEventPresence implements EventPresenceSource {
  constructor(private readonly load: (siteId: string) => PresenceStoredEvent[] | Promise<PresenceStoredEvent[]>) {}

  static of(events: PresenceStoredEvent[]): MemoryEventPresence {
    return new MemoryEventPresence(() => events);
  }

  lastEventAt(siteId: string): Promise<Date | null> {
    return this.newest(siteId, (e) => e.type === "pageview" || e.type === "event");
  }

  lastSeen(siteId: string, signal: FeatureSignal): Promise<Date | null> {
    return this.newest(siteId, (e) => matchesSignal(signal, e.type, e.name ?? ""));
  }

  private async newest(siteId: string, keep: (e: PresenceStoredEvent) => boolean): Promise<Date | null> {
    let latest: number | null = null;
    for (const e of await this.load(siteId)) {
      if (e.site_id !== siteId || !keep(e)) continue;
      const t = Date.parse(e.ts);
      if (latest === null || t > latest) latest = t;
    }
    return latest === null ? null : new Date(latest);
  }
}
