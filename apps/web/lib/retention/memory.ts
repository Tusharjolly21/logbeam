import type { EventPurger } from "./types";

export interface StoredEvent {
  site_id: string;
  /** ISO timestamp. */
  ts: string;
}

/** In-memory EventPurger over a mutable array, for tests. */
export class MemoryEventPurger implements EventPurger {
  busy = false;
  constructor(readonly events: StoredEvent[]) {}

  async listSiteIds(): Promise<string[]> {
    return [...new Set(this.events.map((e) => e.site_id))];
  }

  async isBusy(): Promise<boolean> {
    return this.busy;
  }

  async deleteBefore(siteIds: readonly string[], before: Date): Promise<number> {
    const ids = new Set(siteIds);
    return this.remove((e) => ids.has(e.site_id) && Date.parse(e.ts) < before.getTime());
  }

  async deleteSites(siteIds: readonly string[]): Promise<void> {
    const ids = new Set(siteIds);
    this.remove((e) => ids.has(e.site_id));
  }

  private remove(match: (e: StoredEvent) => boolean): number {
    const keep = this.events.filter((e) => !match(e));
    const removed = this.events.length - keep.length;
    this.events.splice(0, this.events.length, ...keep);
    return removed;
  }
}
