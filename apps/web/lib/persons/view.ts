/** How a person is named on screen: a name or email trait when their app sent one, else their user id. */
export function personTitle(personId: string, properties: Record<string, unknown>): { title: string; subtitle: string | null } {
  const name = text(properties.name) ?? text(properties.full_name) ?? joinName(properties.first_name, properties.last_name);
  const email = text(properties.email);
  if (name) return { title: name, subtitle: email ? `${email} · ${personId}` : personId };
  if (email) return { title: email, subtitle: personId };
  return { title: personId, subtitle: null };
}

/** A trait's value as one line of text: strings as they are, everything else as JSON. */
export function traitText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "–";
  return JSON.stringify(value);
}

/** Traits in display order: name and email first (they head the page), then the rest A to Z. */
export function traitEntries(properties: Record<string, unknown>): [string, string][] {
  const head = ["name", "email"];
  const keys = Object.keys(properties).sort((a, b) => {
    const ia = head.indexOf(a);
    const ib = head.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });
  return keys.map((k) => [k, traitText(properties[k])]);
}

/** Events grouped by calendar day in the site's time zone, keeping their order (newest first). */
export function groupByDay<T extends { ts: string }>(events: readonly T[], timeZone: string): { day: string; events: T[] }[] {
  const f = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone });
  const out: { day: string; events: T[] }[] = [];
  for (const e of events) {
    const day = f.format(new Date(e.ts));
    const last = out.at(-1);
    if (last && last.day === day) last.events.push(e);
    else out.push({ day, events: [e] });
  }
  return out;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const joinName = (a: unknown, b: unknown) => [text(a), text(b)].filter(Boolean).join(" ") || null;
