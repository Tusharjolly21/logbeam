/**
 * A short, stable name for a visitor id, like "Visitor 1845". It is for display only:
 * different ids can share a number, so links always carry the real id.
 */
export function visitorLabel(visitorId: string): string {
  let h = 2166136261;
  for (let i = 0; i < visitorId.length; i++) h = Math.imul(h ^ visitorId.charCodeAt(i), 16777619) >>> 0;
  return `Visitor ${String(h % 10000).padStart(4, "0")}`;
}
