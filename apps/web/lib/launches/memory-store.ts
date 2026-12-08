import { randomUUID } from "node:crypto";
import { MAX_LAUNCHES_PER_SITE, type Launch, type LaunchStore, type NewLaunch } from "./types";

/** Same rules as the Postgres store, in memory. For tests and demo mode. */
export class MemoryLaunchStore implements LaunchStore {
  private readonly launches = new Map<string, Launch>();

  constructor(
    seed: readonly Launch[] = [],
    private readonly newId: () => string = randomUUID,
  ) {
    for (const l of seed) this.launches.set(l.id, l);
  }

  async list(siteId: string): Promise<Launch[]> {
    return [...this.launches.values()].filter((l) => l.siteId === siteId).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime() || (a.id < b.id ? -1 : 1));
  }

  async get(siteId: string, id: string): Promise<Launch | null> {
    const l = this.launches.get(id);
    return l && l.siteId === siteId ? l : null;
  }

  async byToken(token: string): Promise<Launch | null> {
    return [...this.launches.values()].find((l) => l.shareToken !== null && l.shareToken === token) ?? null;
  }

  async add(siteId: string, input: NewLaunch): Promise<Launch | null> {
    if ((await this.list(siteId)).length >= MAX_LAUNCHES_PER_SITE) return null;
    const launch: Launch = { id: this.newId(), siteId, ...input, shareToken: null, createdAt: new Date() };
    this.launches.set(launch.id, launch);
    return launch;
  }

  async end(siteId: string, id: string, at: Date): Promise<Launch | null> {
    const l = await this.get(siteId, id);
    if (!l) return null;
    if (at < l.endsAt && at > l.startsAt) l.endsAt = at;
    return l;
  }

  async setShareToken(siteId: string, id: string, token: string | null): Promise<Launch | null> {
    const l = await this.get(siteId, id);
    if (!l) return null;
    l.shareToken = token;
    return l;
  }

  async remove(siteId: string, id: string): Promise<boolean> {
    return (await this.get(siteId, id)) !== null && this.launches.delete(id);
  }
}
