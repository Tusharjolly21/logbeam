import { AUTO_EVENTS } from "../dashboard/auto-events";
import type { FeatureSignal } from "./types";

/** Names the tracking script sends by itself: seeing them says nothing about custom events being set up. */
export const AUTO_EVENT_NAMES: readonly string[] = Object.keys(AUTO_EVENTS);

/** Whether a stored event (type and name, as in the events table) belongs to a feature. */
export function matchesSignal(signal: FeatureSignal, type: string, name: string): boolean {
  switch (signal) {
    case "custom_events":
      return type === "event" && !AUTO_EVENT_NAMES.includes(name);
    case "vitals":
    case "scroll":
    case "problem":
    case "identify":
      return type === signal;
    case "payments":
      return type === "purchase" || type === "refund";
  }
}

/** The same rule as matchesSignal, as a ClickHouse condition. Only constants: nothing here comes from a request. */
export function signalCondition(signal: FeatureSignal): string {
  switch (signal) {
    case "custom_events":
      return `type = 'event' AND name NOT IN (${AUTO_EVENT_NAMES.map((n) => `'${n}'`).join(", ")})`;
    case "vitals":
    case "scroll":
    case "problem":
    case "identify":
      return `type = '${signal}'`;
    case "payments":
      return "type IN ('purchase', 'refund')";
  }
}
