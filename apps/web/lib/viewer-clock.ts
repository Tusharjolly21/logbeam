/**
 * The viewer's clock: which time zone exact times (a visit at 1:06 PM, "last seen", "started counting at") are
 * shown in. Each person picks it for themselves, apart from the site's own time zone, which keeps deciding where
 * days start in charts and totals.
 *
 * - "mine" (the default): the zone the viewer's browser reports, so 1:06 PM means 1:06 PM on their own clock.
 * - "site": the site's time zone, the same clock as the site's days.
 * - any IANA zone id: a zone they picked by hand ("Show times in New York").
 *
 * The choice and the browser's zone live in two cookies, so server-rendered pages format times in the right zone.
 * Pure and Intl-only: runs the same on the server and in the browser.
 */
import { isValidTimeZone } from "./timezone";
import { modernZone, sameZone, zoneLongName, zoneOffsetLabel, zoneOptions, zonePlace, type ZoneOption } from "./timezone-names";

/** The viewer's choice: "mine", "site" or an IANA zone id. */
export const CLOCK_COOKIE = "lb_clock";
/** The zone the viewer's browser reports, written by the browser itself. */
export const BROWSER_ZONE_COOKIE = "lb_tz";

export type ClockChoice = "mine" | "site" | (string & {});

/** A stored choice, or "mine" when there is none or it names no zone this runtime knows. */
export function parseClockChoice(raw: string | null | undefined): ClockChoice {
  if (!raw || raw === "mine") return "mine";
  if (raw === "site") return "site";
  return isValidTimeZone(raw) ? modernZone(raw) : "mine";
}

/** The browser's zone from its cookie, under its current name, or null when missing or unknown. */
export function parseBrowserZone(raw: string | null | undefined): string | null {
  return raw && isValidTimeZone(raw) ? modernZone(raw) : null;
}

export interface ViewerClock {
  /** The zone every exact time on the page is shown in. */
  zone: string;
  choice: ClockChoice;
  /** The site's own zone: where its days start. */
  siteZone: string;
  /** The viewer's browser zone, once the browser has reported it. */
  mineZone: string | null;
}

/**
 * The zone to show times in. "mine" falls back to the site's zone until the browser has reported its own (the
 * very first page a person opens), so a time is never shown in a zone nobody chose.
 */
export function resolveClock(choice: ClockChoice, siteZone: string, mineZone: string | null): ViewerClock {
  const zone = choice === "site" ? siteZone : choice === "mine" ? (mineZone ?? siteZone) : choice;
  return { zone, choice, siteZone, mineZone };
}

/** The cookie text that stores `value` for a year on every page. */
export function clockCookie(name: typeof CLOCK_COOKIE | typeof BROWSER_ZONE_COOKIE, value: string, secure = false): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** True when the page shows times in another zone than the one `browserZone` would give it (refresh to fix). */
export function needsRefresh(clock: ViewerClock, browserZone: string | null): boolean {
  if (!browserZone || clock.choice !== "mine") return false;
  return !sameZone(clock.zone, browserZone);
}

/** "UTC+5:30" for the clock's zone at `at`: the small label beside a time. */
export function clockLabel(clock: Pick<ViewerClock, "zone">, at: Date = new Date()): string {
  return zoneOffsetLabel(clock.zone, at);
}

/** "India Standard Time (UTC+5:30)" style text, but led by the place when the zone has no name of its own. */
function zoneWords(tz: string, at: Date): string {
  const long = zoneLongName(tz, at);
  const offset = zoneOffsetLabel(tz, at);
  return long === offset ? offset : `${long} · ${offset}`;
}

export interface ClockOption extends ZoneOption {
  /** Shown above the zone list, apart from it. */
  pinned?: boolean;
}

/**
 * The clock menu's rows: "Your time" and "Site's time" first, then every zone the runtime knows (searchable). The
 * viewer's and site's zones still appear in the list too, so a search for "kolkata" finds it either way.
 */
export function clockOptions(clock: ViewerClock, ids: readonly string[], at: Date = new Date()): ClockOption[] {
  const mine = clock.mineZone;
  const pinned: ClockOption[] = [
    {
      value: "mine",
      label: "Your time",
      hint: mine ? zoneWords(mine, at) : "The time zone of this device",
      pinned: true,
    },
    { value: "site", label: "Site's time", hint: `${zoneWords(clock.siteZone, at)} · set in site settings`, pinned: true },
  ];
  const extra = [mine, clock.choice !== "mine" && clock.choice !== "site" ? clock.choice : null].filter((z): z is string => Boolean(z));
  const zones = zoneOptions(ids, at, extra);
  // A hand-picked zone the runtime lists under an alias still shows by its own id.
  const picked = clock.choice !== "mine" && clock.choice !== "site" ? clock.choice : null;
  if (picked && !zones.some((o) => o.value === picked)) zones.push({ value: picked, label: zonePlace(picked), hint: zoneWords(picked, at) });
  return [...pinned, ...zones];
}

/** "Times in India Standard Time (UTC+5:30), your time": what the label's tooltip says. */
export function clockTitle(clock: ViewerClock, at: Date = new Date()): string {
  const words = zoneLongName(clock.zone, at);
  const offset = zoneOffsetLabel(clock.zone, at);
  const name = words === offset ? offset : `${words} (${offset})`;
  const whose = clock.choice === "mine" && clock.mineZone ? ", your time" : sameZone(clock.zone, clock.siteZone) ? ", the site's time" : "";
  return `Times in ${name}${whose}. Click to change.`;
}
