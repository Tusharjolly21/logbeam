/**
 * Events the tracking script records on its own (see packages/script trackLinks): their names as
 * sent, and how the dashboard shows them. Each has the clicked link as its `url` property.
 */
export const AUTO_EVENTS = {
  outbound_click: "Outbound link clicks",
  file_download: "File downloads",
} as const;

export type AutoEvent = keyof typeof AUTO_EVENTS;

export const isAutoEvent = (name: string): name is AutoEvent => Object.hasOwn(AUTO_EVENTS, name);

/** Display text of an event name: the built-in ones get a readable name, others show as sent ("" shows the empty label). */
export const eventLabel = (name: string): string | null => (isAutoEvent(name) ? AUTO_EVENTS[name] : name || null);
