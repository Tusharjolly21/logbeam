import { propertyChoices, propertyLabel } from "../search-console/properties";
import type { Availability } from "../search-console/service";
import type { SearchConsoleConnection, SearchConsoleProperty } from "../search-console/types";

export interface PropertyChoice {
  url: string;
  name: string;
  kind: string;
  /** Covers the site's domain (or a parent of it). */
  matches: boolean;
}

/** What the Search Console settings page shows, worked out on the server. */
export type SearchConsoleView =
  | { kind: "unavailable"; reason: Exclude<Availability, "ready"> }
  | { kind: "disconnected" }
  | { kind: "broken"; email: string; reason: string; since: Date }
  /** Connected, but no property is picked yet. `choices` is null when Google could not list them just now. */
  | { kind: "pick"; email: string; connectedAt: Date; choices: PropertyChoice[] | null; listError: string | null }
  | { kind: "connected"; email: string; connectedAt: Date; property: PropertyChoice; choices: PropertyChoice[] | null; listError: string | null };

export function choicesFor(domain: string, properties: SearchConsoleProperty[]): PropertyChoice[] {
  return propertyChoices(domain, properties).map((c) => ({ ...c, ...propertyLabel(c.url) }));
}

export function searchConsoleView(input: {
  availability: Availability;
  connection: SearchConsoleConnection | null;
  domain: string;
  /** The account's properties, or the reason Google could not list them; null when not asked (not connected). */
  properties: { ok: true; value: SearchConsoleProperty[] } | { ok: false; error: string } | null;
}): SearchConsoleView {
  const { availability, connection: c, domain, properties } = input;
  if (availability !== "ready") return { kind: "unavailable", reason: availability };
  if (!c) return { kind: "disconnected" };
  if (c.brokenAt) return { kind: "broken", email: c.googleEmail, reason: c.brokenReason ?? "", since: c.brokenAt };
  const choices = properties?.ok ? choicesFor(domain, properties.value) : null;
  const listError = properties && !properties.ok ? properties.error : null;
  if (!c.property) return { kind: "pick", email: c.googleEmail, connectedAt: c.connectedAt, choices, listError };
  const matches = choices?.find((x) => x.url === c.property)?.matches ?? true;
  return { kind: "connected", email: c.googleEmail, connectedAt: c.connectedAt, property: { url: c.property, matches, ...propertyLabel(c.property) }, choices, listError };
}

/** The pill at the top of the page. */
export function searchConsoleStatus(view: SearchConsoleView): { label: string; tone: "good" | "waiting" | "bad" | "off" } {
  switch (view.kind) {
    case "unavailable":
      return { label: "Not available yet", tone: "off" };
    case "disconnected":
      return { label: "Not connected", tone: "off" };
    case "broken":
      return { label: "Needs reconnecting", tone: "bad" };
    case "pick":
      return { label: "Pick a property", tone: "waiting" };
    case "connected":
      return { label: "Connected", tone: "good" };
  }
}

/** The ?google= note after coming back from Google's screens. */
export type ConnectNote = "connected" | "pick" | "cancelled" | "scope" | "failed" | "unavailable";

export function connectNote(value: string | undefined): ConnectNote | null {
  return value === "connected" || value === "pick" || value === "cancelled" || value === "scope" || value === "failed" || value === "unavailable" ? value : null;
}

export const CONNECT_NOTES: Record<ConnectNote, { tone: "good" | "info" | "warning" | "critical"; title: string; text: string }> = {
  connected: { tone: "good", title: "Connected.", text: "LogBeam found the property for this site and reads it from now on." },
  pick: { tone: "info", title: "Signed in with Google.", text: "Now pick which Search Console property belongs to this site." },
  cancelled: { tone: "info", title: "Nothing was connected.", text: "You left Google's screen before allowing access. Connect again whenever you like." },
  scope: { tone: "warning", title: "Google did not share Search Console.", text: "On Google's screen, leave the box for Search Console ticked. Connect again to try once more." },
  failed: { tone: "critical", title: "Google did not finish connecting.", text: "Nothing was saved. Try again in a minute." },
  unavailable: { tone: "warning", title: "Connecting Google is not switched on yet.", text: "This LogBeam server has no Google sign-in set up." },
};
