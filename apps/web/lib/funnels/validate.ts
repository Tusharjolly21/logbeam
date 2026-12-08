import type { Goal, GoalMatcher } from "../goals/types";
import { parseGoalInput } from "../goals/validate";
import { DEFAULT_WINDOW_DAYS, MAX_FUNNELS_PER_SITE, MAX_STEPS, MAX_WINDOW_DAYS, MIN_STEPS, type CreateFunnelResult, type FunnelStep, type NewFunnel } from "./types";

export type FunnelInputResult = { ok: true; value: NewFunnel } | { ok: false; error: string };

const MAX_NAME = 80;

/**
 * Validates the "new funnel" form: a name and goal ids in step order. Steps are copied from
 * the site's own goals, so a goal id from another site simply does not resolve.
 */
export function parseFunnelInput(input: { name?: unknown; goalIds: unknown[]; windowDays?: unknown }, goals: readonly Goal[]): FunnelInputResult {
  const name = parseName(input.name);
  if (!name.ok) return name;
  const windowDays = parseWindow(input.windowDays);
  if (!windowDays.ok) return windowDays;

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
  return { ok: true, value: { name: name.value, steps, windowDays: windowDays.value } };
}

/**
 * Validates a funnel given as its steps (from an AI tool), each checked like a new goal. Steps do
 * not need to be saved goals: funnels keep their own copy of each step anyway.
 */
export function parseFunnelSteps(input: { name?: unknown; steps: readonly { kind?: unknown; match?: unknown; name?: unknown }[]; windowDays?: unknown }): FunnelInputResult {
  const name = parseName(input.name);
  if (!name.ok) return name;
  const windowDays = parseWindow(input.windowDays);
  if (!windowDays.ok) return windowDays;
  if (input.steps.length < MIN_STEPS) return { ok: false, error: `A funnel needs at least ${MIN_STEPS} steps.` };
  if (input.steps.length > MAX_STEPS) return { ok: false, error: `A funnel can have at most ${MAX_STEPS} steps.` };
  const steps: FunnelStep[] = [];
  for (const [i, raw] of input.steps.entries()) {
    const step = parseGoalInput(raw);
    if (!step.ok) return { ok: false, error: `Step ${i + 1}: ${step.error}` };
    const prev = steps[i - 1];
    if (prev && sameMatcher(prev, step.value)) return { ok: false, error: "The same step cannot come twice in a row." };
    steps.push(step.value);
  }
  return { ok: true, value: { name: name.value, steps, windowDays: windowDays.value } };
}

const sameMatcher = (a: GoalMatcher, b: GoalMatcher) => a.kind === b.kind && a.match === b.match;

/** Whole days, 1 to MAX_WINDOW_DAYS; a missing or empty value is the default (same day). Form values arrive as strings. */
function parseWindow(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: DEFAULT_WINDOW_DAYS };
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > MAX_WINDOW_DAYS) return { ok: false, error: `Pick a window of 1 to ${MAX_WINDOW_DAYS} days.` };
  return { ok: true, value: n };
}

function parseName(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return { ok: false, error: "Give the funnel a name." };
  if (name.length > MAX_NAME) return { ok: false, error: `Name can be at most ${MAX_NAME} characters.` };
  return { ok: true, value: name };
}

/** What to tell someone whose funnel the store refused. */
export const FUNNEL_CREATE_ERRORS: Record<Extract<CreateFunnelResult, { ok: false }>["error"], string> = {
  duplicate: "A funnel with this name already exists.",
  limit: `A site can have at most ${MAX_FUNNELS_PER_SITE} funnels. Delete one first.`,
};
