import type { Goal } from "../goals/types";
import { MAX_STEPS, MIN_STEPS, type NewFunnel } from "./types";

export type FunnelInputResult = { ok: true; value: NewFunnel } | { ok: false; error: string };

const MAX_NAME = 80;

/**
 * Validates the "new funnel" form: a name and goal ids in step order. Steps are copied from
 * the site's own goals, so a goal id from another site simply does not resolve.
 */
export function parseFunnelInput(input: { name?: unknown; goalIds: unknown[] }, goals: readonly Goal[]): FunnelInputResult {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) return { ok: false, error: "Give the funnel a name." };
  if (name.length > MAX_NAME) return { ok: false, error: `Name can be at most ${MAX_NAME} characters.` };

  const ids = input.goalIds.filter((id): id is string => typeof id === "string" && id !== "");
  if (ids.length < MIN_STEPS) return { ok: false, error: `A funnel needs at least ${MIN_STEPS} steps.` };
  if (ids.length > MAX_STEPS) return { ok: false, error: `A funnel can have at most ${MAX_STEPS} steps.` };
  const byId = new Map(goals.map((g) => [g.id, g]));
  const steps = [];
  for (const [i, id] of ids.entries()) {
    const goal = byId.get(id);
    if (!goal) return { ok: false, error: "One of the steps is no longer a goal. Reload and try again." };
    if (i > 0 && ids[i - 1] === id) return { ok: false, error: "The same goal cannot be two steps in a row." };
    steps.push({ kind: goal.kind, match: goal.match, name: goal.name });
  }
  return { ok: true, value: { name, steps } };
}
