import { randomUUID } from "node:crypto";
import { MAX_GOALS_PER_SITE, type CreateResult, type Goal, type GoalStore, type NewGoal } from "./types";

/** Process-local store for tests and demo mode. Goals are lost on restart. */
export class MemoryGoalStore implements GoalStore {
  private readonly goals: Goal[] = [];

  constructor(
    seed: Goal[] = [],
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
  ) {
    this.goals.push(...seed);
  }

  async list(siteId: string): Promise<Goal[]> {
    return this.goals.filter((g) => g.siteId === siteId).map((g) => ({ ...g }));
  }

  async create(siteId: string, input: NewGoal): Promise<CreateResult> {
    const mine = this.goals.filter((g) => g.siteId === siteId);
    if (mine.some((g) => g.kind === input.kind && g.match === input.match)) return { ok: false, error: "duplicate" };
    if (mine.length >= MAX_GOALS_PER_SITE) return { ok: false, error: "limit" };
    const goal: Goal = { id: this.newId(), siteId, kind: input.kind, match: input.match, name: input.name, createdAt: this.now() };
    this.goals.push(goal);
    return { ok: true, goal: { ...goal } };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const i = this.goals.findIndex((g) => g.siteId === siteId && g.id === id);
    if (i < 0) return false;
    this.goals.splice(i, 1);
    return true;
  }
}
