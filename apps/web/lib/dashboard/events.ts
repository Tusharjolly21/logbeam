import type { DateRange } from "../range";
import type { EventRow, EventStats } from "../stats/types";

export type EventsReport =
  | { kind: "names"; rows: EventRow[] }
  | { kind: "properties"; name: string; keys: string[]; prop: string | null; rows: EventRow[] };

export interface EventsSelection {
  /** ?event= : drill into one event's properties. */
  event?: string;
  /** ?prop= : which property to break down; defaults to the most frequent one. */
  prop?: string;
}

/** Longest event name the collector accepts; anything longer cannot match and is ignored. */
const MAX_NAME = 100;
const MAX_KEYS = 20;

/** The custom events card: all event names, or one event's property breakdown. */
export async function loadEventsReport(
  store: EventStats,
  siteId: string,
  range: DateRange,
  selection: EventsSelection,
  limit = 10,
): Promise<EventsReport> {
  const name = selection.event?.trim();
  if (!name || name.length > MAX_NAME) return { kind: "names", rows: await store.eventNames(siteId, range, limit) };

  const keys = await store.eventPropertyKeys(siteId, range, name, MAX_KEYS);
  const prop = selection.prop && keys.includes(selection.prop) ? selection.prop : (keys[0] ?? null);
  const rows = prop ? await store.eventProperty(siteId, range, name, prop, limit) : [];
  return { kind: "properties", name, keys, prop, rows };
}
