/* What the Revenue settings rows say, worked out from the stored state. Pure, so it is tested without a page. */

export type ProviderStatus = "off" | "waiting" | "connected";

/** Not added yet, added but waiting for its signing secret, or connected. */
export function providerStatus(endpoint: { hasSecret: boolean } | null): ProviderStatus {
  if (!endpoint) return "off";
  return endpoint.hasSecret ? "connected" : "waiting";
}

/** "1 of 3 connected", or "None connected yet". */
export function connectedSummary(statuses: readonly ProviderStatus[]): string {
  const n = statuses.filter((s) => s === "connected").length;
  return n === 0 ? "None connected yet" : `${n} of ${statuses.length} connected`;
}

/** "a", "a and b", "a, b and c". */
export function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "Dec 9" (and the year when it is not `now`'s), in UTC so the server and the browser agree. */
export function shortDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}
