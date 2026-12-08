/**
 * A UUID derived from its parts with SHA-256: the same parts always give the same id. Used for events whose
 * sender retries (server events, payments), so a retry is stored and counted once. Laid out as a version 4
 * UUID so it passes the same check as ids made in the browser.
 */
export async function stableUuid(parts: readonly string[]): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(parts));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data)).slice(0, 16);
  hash[6] = (hash[6]! & 0x0f) | 0x40;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
