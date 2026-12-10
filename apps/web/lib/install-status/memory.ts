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
    return this.boundary(siteId, (e) => e.type === "pageview" || e.type === "event");
  }

  lastSeen(siteId: string, signal: FeatureSignal): Promise<Date | null> {
    return this.boundary(siteId, (e) => matchesSignal(signal, e.type, e.name ?? ""));
  }

  firstEventAt(siteId: string): Promise<Date | null> {
    return this.boundary(siteId, (e) => e.type === "pageview" || e.type === "event", true);
  }

  /** The newest (or, `oldest`, the oldest) matching event's time. */
  private async boundary(siteId: string, keep: (e: PresenceStoredEvent) => boolean, oldest = false): Promise<Date | null> {
    let found: number | null = null;
    for (const e of await this.load(siteId)) {
      if (e.site_id !== siteId || !keep(e)) continue;
      const t = Date.parse(e.ts);
      if (found === null || (oldest ? t < found : t > found)) found = t;
    }
    return found === null ? null : new Date(found);
  }
}
