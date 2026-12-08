import { randomUUID } from "node:crypto";
import { DEFAULT_WINDOW_DAYS, MAX_FUNNELS_PER_SITE, type CreateFunnelResult, type Funnel, type FunnelStore, type NewFunnel } from "./types";

const copy = (f: Funnel): Funnel => ({ ...f, steps: f.steps.map((s) => ({ ...s })) });

/** Process-local store for tests and demo mode. Funnels are lost on restart. */
export class MemoryFunnelStore implements FunnelStore {
  private readonly funnels: Funnel[] = [];

  constructor(
    seed: Funnel[] = [],
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
  ) {
    this.funnels.push(...seed.map(copy));
  }

  async list(siteId: string): Promise<Funnel[]> {
    return this.funnels.filter((f) => f.siteId === siteId).map(copy);
  }

  async create(siteId: string, input: NewFunnel): Promise<CreateFunnelResult> {
    const mine = this.funnels.filter((f) => f.siteId === siteId);
    if (mine.some((f) => f.name === input.name)) return { ok: false, error: "duplicate" };
    if (mine.length >= MAX_FUNNELS_PER_SITE) return { ok: false, error: "limit" };
    const funnel: Funnel = { id: this.newId(), siteId, name: input.name, steps: input.steps.map((s) => ({ ...s })), windowDays: input.windowDays ?? DEFAULT_WINDOW_DAYS, createdAt: this.now() };
    this.funnels.push(funnel);
    return { ok: true, funnel: copy(funnel) };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const i = this.funnels.findIndex((f) => f.siteId === siteId && f.id === id);
    if (i < 0) return false;
    this.funnels.splice(i, 1);
    return true;
  }
}
