/**
 * Site problems for LogBeam: where a site is broken or annoying. One optional add-on that notices
 *
 * - pages that were not found (the server answered 404, the page says "not found", or it carries
 *   <meta name="logbeam-404">), with where the visitor came from, so you can see who links to it;
 * - rage clicks: 3 or more clicks on the same spot within a second of each other;
 * - forms people started filling in and left without sending, with the last field they touched.
 *
 * Each is sent through the tracker as an "lb:" event that LogBeam keeps apart from traffic and the
 * plan's events. Nothing a visitor types is ever read: forms and fields are named by their id, name or label,
 * and an element's text is only used for links, buttons and labels.
 *
 * Back and forward navigation changes the URL before any script hears of it, so forms left that way
 * are not counted; the next page is still checked.
 *
 * Script tag, next to the tracker:
 *   <script defer src="https://cdn.logbeam.io/problems.js"></script>
 *
 * npm, after init():
 *   import { trackProblems } from "@logbeam/script";
 *   trackProblems();
 */
export const NOT_FOUND_EVENT = "lb:not_found";
export const RAGE_CLICK_EVENT = "lb:rage_click";
export const FORM_LEFT_EVENT = "lb:form_left";
export const FORM_SENT_EVENT = "lb:form_sent";

/** Clicks this close in time (ms) and space (px) to the burst's first click belong to the same burst. */
export const RAGE_GAP_MS = 1000;
export const RAGE_RADIUS_PX = 30;
/** A burst of this many clicks is a rage click. */
export const RAGE_MIN_CLICKS = 3;
/** How long after a page shows to look for "not found" clues, so a single-page app has drawn it. */
export const NOT_FOUND_DELAY_MS = 1000;
/** Longest text sent in any property (LogBeam refuses longer). */
const MAX_TEXT = 120;

export type ProblemReport = (name: string, props: Record<string, unknown>) => void;

const clip = (s: string, n = MAX_TEXT) => s.replace(/\s+/g, " ").trim().slice(0, n);

const NOT_FOUND_RE = /(^|\D)404(\D|$)|not found|(could not|couldn't|can't|cannot) be found|does(n't| not) exist/i;

/** Whether a page's title or main heading says it was not found. */
export function saysNotFound(title: string, heading: string): boolean {
  return NOT_FOUND_RE.test(title) || (heading.length < 80 && NOT_FOUND_RE.test(heading));
}

/** Where a visitor came from, without query strings: a path on this site, or the other site's host. */
export function fromOf(referrer: string, origin: string): string | undefined {
  try {
    const u = new URL(referrer);
    return clip(u.origin === origin ? u.pathname : u.hostname.replace(/^www\./, "")) || undefined;
  } catch {
    // No referrer, or not a URL.
  }
}

/** The parts of a DOM element used to name it. */
export interface ElementLike {
  tagName: string;
  id: string;
  textContent: string | null;
  getAttribute(name: string): string | null;
  closest(selector: string): ElementLike | null;
}

/** Elements whose own text names them. Any other element's text may be a visitor's own data, so it is never read. */
const NAMED_BY_TEXT = "a,button,label,summary,[role=button],[role=link],[role=tab],[role=menuitem]";
const INTERACTIVE = `${NAMED_BY_TEXT},input,select,textarea`;

/**
 * A short, readable name for what was clicked: `button "Buy now"`, `a "Pricing"`, `img#hero`, `div.card`.
 * Clicks inside a link or button name that link or button.
 */
export function describeTarget(clicked: ElementLike): string {
  const el = clicked.closest(INTERACTIVE) ?? clicked;
  const tag = el.tagName.toLowerCase();
  const label = el.getAttribute("aria-label") || (el.closest(NAMED_BY_TEXT) === el && el.textContent) || el.getAttribute("alt") || el.getAttribute("title") || "";
  if (clip(label)) return clip(`${tag} "${clip(label, 60)}"`);
  if (el.id) return clip(`${tag}#${el.id}`);
  // Utility classes with variants or arbitrary values (hover:x, w-[3px]) say nothing about the element.
  const cls = (el.getAttribute("class") ?? "").split(/\s+/).find((c) => c && !/[:[\]/]/.test(c));
  return clip(cls ? `${tag}.${cls}` : tag);
}

/** A form's name: its id, name or label, else its place on the page ("form 2"). */
export function formName(form: ElementLike, index: number): string {
  const id = form.id;
  return clip(id ? `#${id}` : form.getAttribute("name") || form.getAttribute("aria-label") || `form ${index + 1}`);
}

/** A field's name: its name, id, label or placeholder, else its type. Never its value. */
export function fieldName(field: ElementLike): string {
  return clip(field.getAttribute("name") || field.id || field.getAttribute("aria-label") || field.getAttribute("placeholder") || field.getAttribute("type") || field.tagName.toLowerCase());
}

/** One click, as the detector sees it. `skip`: a click in a text field, where repeated clicks select text. */
export interface ClickInfo {
  x: number;
  y: number;
  target: string;
  skip?: boolean;
}

export interface ProblemsEnv {
  /** The HTTP status of the first page load, when the browser tells (not Safari). */
  status(): number | undefined;
  /** Clues on the page shown now. `marked`: it carries <meta name="logbeam-404">. */
  clues(): { title: string; heading: string; marked: boolean };
  path(): string;
  /** Where the first page load came from (document.referrer) and this site's origin. */
  referrer: string;
  origin: string;
  now(): number;
  later(fn: () => void, ms: number): void;
  /** Whether the visitor has text selected (three clicks select a paragraph: not a rage click). */
  selecting(): boolean;
  onClick(fn: (c: ClickInfo) => void): void;
  /** `key` is the form itself; a form keeps its state while it stays on the page. */
  onInput(fn: (key: object, form: string, field: string) => void): void;
  onSubmit(fn: (key: object, form: string) => void): void;
  /** `leave` runs when the page is hidden, closed, or about to change by pushState; `arrive` after a new page is shown. */
  onNavigate(leave: () => void, arrive: () => void): void;
}

/** Watches for problems and hands each to `report` (see the module comment). */
export function observeProblems(report: ProblemReport, env: ProblemsEnv = browserProblemsEnv()) {
  // Not found pages: once per page view.
  let view = 0;
  let found = false;
  const notFound = (from: string | undefined) => {
    if (found) return;
    found = true;
    report(NOT_FOUND_EVENT, from ? { from } : {});
  };
  const look = (from: string | undefined) => {
    const v = view;
    env.later(() => {
      const c = env.clues();
      if (v === view && (c.marked || saysNotFound(c.title, c.heading))) notFound(from);
    }, NOT_FOUND_DELAY_MS);
  };
  const firstFrom = fromOf(env.referrer, env.origin);
  if (env.status() === 404) notFound(firstFrom);
  else look(firstFrom);

  // Rage clicks: a burst ends when no click follows within RAGE_GAP_MS, or the page is left.
  // `sel`: some click of the burst selected text (a triple click selects a paragraph), so it was not rage.
  let burst: (ClickInfo & { n: number; last: number; sel: boolean }) | null = null;
  const endBurst = () => {
    const b = burst;
    burst = null;
    if (b && b.n >= RAGE_MIN_CLICKS && !b.sel) report(RAGE_CLICK_EVENT, { target: b.target, clicks: Math.min(b.n, 100) });
  };
  env.onClick((c) => {
    if (c.skip) return endBurst();
    const t = env.now();
    const b = burst;
    if (b && b.target === c.target && t - b.last <= RAGE_GAP_MS && Math.hypot(c.x - b.x, c.y - b.y) <= RAGE_RADIUS_PX) {
      b.n++;
      b.last = t;
    } else {
      endBurst();
      burst = { ...c, n: 1, last: t, sel: false };
    }
    burst!.sel ||= env.selecting();
    const mine = burst;
    env.later(() => burst === mine && env.now() - mine!.last >= RAGE_GAP_MS && endBurst(), RAGE_GAP_MS);
  });

  // Forms: started (touched), left (counted as left once), and sent.
  const forms = new Map<object, { form: string; field: string; left: boolean }>();
  env.onInput((key, form, field) => {
    const f = forms.get(key);
    if (f) f.field = field;
    else forms.set(key, { form, field, left: false });
  });
  env.onSubmit((key) => {
    const f = forms.get(key);
    if (!f) return; // Never touched: a button-only form (sign out, delete), not one someone fills in.
    forms.delete(key);
    report(FORM_SENT_EVENT, f.left ? { form: f.form, returned: true } : { form: f.form });
  });

  let prev = env.path();
  env.onNavigate(
    () => {
      endBurst();
      for (const f of forms.values()) {
        if (f.left) continue;
        f.left = true;
        report(FORM_LEFT_EVENT, { form: f.form, field: f.field });
      }
    },
    () => {
      const from = clip(prev) || undefined;
      view++;
      found = false;
      forms.clear();
      prev = env.path();
      look(from);
    },
  );
}

export function browserProblemsEnv(w: Window = window): ProblemsEnv {
  const doc = w.document;
  const nav = w.performance?.getEntriesByType?.("navigation")[0] as { responseStatus?: number } | undefined;
  const formOf = (t: EventTarget | null) => (t as Element | null)?.closest?.("form") ?? null;
  return {
    status: () => nav?.responseStatus,
    clues: () => ({ title: doc.title, heading: doc.querySelector("h1")?.textContent ?? "", marked: !!doc.querySelector('meta[name="logbeam-404"]') }),
    path: () => w.location.pathname,
    referrer: doc.referrer,
    origin: w.location.origin,
    now: () => Date.now(),
    later: (fn, ms) => void w.setTimeout(fn, ms),
    selecting: () => !(w.getSelection?.()?.isCollapsed ?? true),
    onClick: (fn) =>
      doc.addEventListener(
        "click",
        (e) => {
          const el = e.target as HTMLElement | null;
          if (!el?.closest) return;
          fn({ x: e.clientX, y: e.clientY, target: describeTarget(el), skip: !!el.closest("input,textarea,select,[contenteditable]") });
        },
        true,
      ),
    onInput: (fn) =>
      doc.addEventListener(
        "input",
        (e) => {
          const field = e.target as HTMLInputElement;
          const form = formOf(field);
          if (form && field.type !== "hidden") fn(form, formName(form, Array.prototype.indexOf.call(doc.forms, form)), fieldName(field));
        },
        true,
      ),
    onSubmit: (fn) =>
      doc.addEventListener(
        "submit",
        (e) => {
          const form = e.target as HTMLFormElement;
          fn(form, formName(form, Array.prototype.indexOf.call(doc.forms, form)));
        },
        true,
      ),
    onNavigate(leave, arrive) {
      // Capture phase, so these run before the tracker's own listeners flush its queue.
      doc.addEventListener("visibilitychange", () => doc.visibilityState === "hidden" && leave(), true);
      w.addEventListener("pagehide", leave, true);
      w.addEventListener("popstate", arrive, true);
      // Only a move to another path leaves the page: apps also push to change a filter or a tab in the query.
      const push = w.history.pushState;
      w.history.pushState = function (this: History, ...args: Parameters<History["pushState"]>) {
        const moves = args[2] != null && new URL(args[2], w.location.href).pathname !== w.location.pathname;
        if (moves) leave();
        const result = push.apply(this, args);
        if (moves) arrive();
        return result;
      };
    },
  };
}
