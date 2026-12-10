/* What the General settings rows say, worked out from the form's values. Pure, so it is tested without a page. */

/** The origins textarea as a clean list: one per line, blanks dropped. */
export function originLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** "https://www.nexus-ui.com" -> "www.nexus-ui.com"; anything unparsable is shown as typed. */
export function originHost(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

/** Under "Allowed websites": who may send visits, in words. */
export function originsSummary(text: string): string {
  const hosts = originLines(text).map(originHost);
  if (hosts.length === 0) return "No website can send visits yet";
  if (hosts.length === 1) return `Only ${hosts[0]} can send visits`;
  if (hosts.length === 2) return `${hosts[0]} and ${hosts[1]} can send visits`;
  return `${hosts[0]} and ${hosts.length - 1} more can send visits`;
}

/** Under "Tracking mode": what the chosen mode does, in one line. */
export function modeHint(mode: string): string {
  return mode === "product"
    ? "Remembers returning visitors with an anonymous id, so visits join up with sign-ins and sales"
    : "No cookies or storage. Visitors are counted, but not remembered between days";
}
