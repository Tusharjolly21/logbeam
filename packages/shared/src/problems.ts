/**
 * Site problems, from the optional problems add-on (packages/script, problems.js): pages that were not
 * found, rage clicks (the same spot clicked again and again in a moment), and forms people started
 * but left. Sent through the tracker as events, so consent, Do Not Track and Product mode ids work
 * as for any event, and stored apart under the type `problem`: they never count as traffic, a
 * custom event, an interaction that ends a bounce, or a billable event.
 *
 * No property ever holds what a visitor typed: forms and fields are named by their id, name or label.
 * The names carry an "lb:" prefix so they never take over a custom event a site already sends (a site's
 * own "form_submit" stays a custom event).
 */

/** A page that answered "not found". `from`: the site path the visitor came from, or the other site's host. */
export const NOT_FOUND_EVENT = "lb:not_found";
/** One burst of clicks on the same spot. `target` describes the element, `clicks` how many. */
export const RAGE_CLICK_EVENT = "lb:rage_click";
/** A form the visitor started filling in and left without sending. `field`: the last field they touched. */
export const FORM_ABANDON_EVENT = "lb:form_left";
/** A form sent. `returned` is set when the visitor had left it (and it was counted as left) before coming back to send it. */
export const FORM_SUBMIT_EVENT = "lb:form_sent";

export const PROBLEM_TYPE = "problem";

export const PROBLEM_EVENTS = [NOT_FOUND_EVENT, RAGE_CLICK_EVENT, FORM_ABANDON_EVENT, FORM_SUBMIT_EVENT] as const;
export type ProblemEvent = (typeof PROBLEM_EVENTS)[number];

/** Longest text a problem property may hold. The add-on trims to this before sending. */
export const PROBLEM_TEXT_MAX = 120;
/** Most clicks one rage click may report: past this a burst is a script or a stuck key. */
export const RAGE_CLICKS_MAX = 100;

type Props = Record<string, unknown>;

const isProps = (p: unknown): p is Props => typeof p === "object" && p !== null && !Array.isArray(p);
const text = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= PROBLEM_TEXT_MAX;
const only = (p: Props, allowed: readonly string[]) => Object.keys(p).every((k) => allowed.includes(k));

/** Whether `props` is a valid set of properties for the problem event `name`. */
export function validProblem(name: ProblemEvent, props: unknown): boolean {
  // The page not found event may come with no properties at all (a hand-written call).
  if (name === NOT_FOUND_EVENT && props === undefined) return true;
  if (!isProps(props)) return false;
  switch (name) {
    case NOT_FOUND_EVENT:
      return only(props, ["from"]) && (props.from === undefined || text(props.from));
    case RAGE_CLICK_EVENT: {
      const c = props.clicks;
      return only(props, ["target", "clicks"]) && text(props.target) && typeof c === "number" && Number.isInteger(c) && c >= 3 && c <= RAGE_CLICKS_MAX;
    }
    case FORM_ABANDON_EVENT:
      return only(props, ["form", "field"]) && text(props.form) && (props.field === undefined || text(props.field));
    case FORM_SUBMIT_EVENT:
      return only(props, ["form", "returned"]) && text(props.form) && (props.returned === undefined || props.returned === true);
  }
}
