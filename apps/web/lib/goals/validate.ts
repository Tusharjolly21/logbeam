import { EVENT_NAME_RE, RESERVED_EVENT_NAMES } from "@logbeam/shared";
import { MAX_GOALS_PER_SITE, type CreateResult, type NewGoal } from "./types";

export type GoalInputResult = { ok: true; value: NewGoal } | { ok: false; error: string };

const MAX_PATH = 200;
const MAX_NAME = 80;
/** Characters allowed in a page pattern: URL path characters plus `*`. No spaces, query or fragment. */
const PATH_RE = /^\/[A-Za-z0-9\-._~!$&'()+,;=:@%/*]*$/;

/** Validates the "new goal" form. Returns user-facing error messages. */
export function parseGoalInput(input: { kind?: unknown; match?: unknown; name?: unknown }): GoalInputResult {
  const kind = input.kind;
  const match = typeof input.match === "string" ? input.match.trim() : "";
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length > MAX_NAME) return { ok: false, error: `Name can be at most ${MAX_NAME} characters.` };

  if (kind === "page") {
    if (!match.startsWith("/")) return { ok: false, error: "A page goal starts with /, for example /pricing or /blog/*." };
    if (match.length > MAX_PATH) return { ok: false, error: `Page pattern can be at most ${MAX_PATH} characters.` };
    if (!PATH_RE.test(match) || match.includes("***")) return { ok: false, error: "Use a path without spaces, query string or #. * and ** are wildcards." };
    return { ok: true, value: { kind, match, name: name || `Visit ${match}` } };
  }
  if (kind === "event") {
    if (!EVENT_NAME_RE.test(match)) return { ok: false, error: "Event names start with a letter and use letters, digits, . _ : or -." };
    if (RESERVED_EVENT_NAMES.includes(match)) return { ok: false, error: `"${match}" is reserved. Use a page goal for page views.` };
    return { ok: true, value: { kind, match, name: name || match } };
  }
  return { ok: false, error: "Choose a page or a custom event." };
}

/** What to tell someone whose goal the store refused. */
export const GOAL_CREATE_ERRORS: Record<Extract<CreateResult, { ok: false }>["error"], string> = {
  duplicate: "A goal for this already exists.",
  limit: `A site can have at most ${MAX_GOALS_PER_SITE} goals. Delete one first.`,
};
