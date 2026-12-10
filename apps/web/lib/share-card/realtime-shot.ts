import { countryName } from "../dashboard/labels";
import { formatCount, formatRate } from "../format";
import type { RealtimeSnapshot } from "../realtime/types";
import { aggregatePins, counted, plural, SHOT_ROWS, type CardShot, type ShotRow } from "./model";
import type { ShareOptions } from "./options";

/** The realtime picture has no period: it is whoever is on the site at the moment it is drawn. */
export const RIGHT_NOW = "Right now";

/** The pages the realtime picture reads: the rows it draws and more to count them ("20+ pages" past that). */
export const REALTIME_PAGES = 20;

const pageLabel = (path: string) => (path === "/" ? "Home page" : path);

/** Where the people on the site right now are: "From 4 countries", "All from Germany", or "" with nobody there. */
function placesNote(countries: readonly string[]): string {
  if (countries.length === 0) return "";
  if (countries.length === 1) return `All from ${countryName(countries[0]!)}`;
  return `From ${plural(countries.length, "country", "countries")}`;
}

/**
 * Who is on the site right now, as the data of its share image: a headline a person would say out loud ("12 people
 * on nexus-ui.com right now"), the pages they are reading as rows, and their countries lit on the globe. Hidden
 * numbers name the countries and pages but never how many people there are.
 */
export function realtimeShot(snapshot: Pick<RealtimeSnapshot, "visitors" | "pages" | "countries">, site: { name: string; domain: string }, options: Pick<ShareOptions, "hideNumbers">): CardShot {
  const total = snapshot.pages.reduce((s, p) => s + p.visitors, 0) || snapshot.visitors;
  const max = Math.max(1, ...snapshot.pages.slice(0, SHOT_ROWS).map((p) => p.visitors));
  const rows: ShotRow[] = snapshot.pages.slice(0, SHOT_ROWS).map((p) => ({
    key: p.path,
    label: pageLabel(p.path),
    share: total > 0 ? formatRate(p.visitors / total) : "0%",
    bar: p.visitors / max,
    value: options.hideNumbers ? null : formatCount(p.visitors),
    mark: null,
  }));
  const pins = aggregatePins(
    snapshot.countries.map((c) => ({ country: /^[A-Za-z]{2}$/.test(c.country) ? c.country.toUpperCase() : null, weight: c.visitors })),
    snapshot.countries.reduce((s, c) => s + c.visitors, 0),
  );
  const places = placesNote(pins.map((p) => p.country));
  const pages = counted(snapshot.pages.length, snapshot.pages.length >= REALTIME_PAGES, "page", "pages");
  const top = rows[0];
  const quiet = snapshot.visitors === 0;

  let headline: string;
  let sub: string;
  if (quiet) {
    headline = `Quiet on ${site.domain} right now`;
    sub = "Nobody in the last few minutes";
  } else if (options.hideNumbers) {
    headline = pins.length === 1 ? `People from ${pins[0]!.label} on ${site.domain} right now` : pins.length > 1 ? `People from ${plural(pins.length, "country", "countries")} on ${site.domain} right now` : `Live on ${site.domain} right now`;
    sub = top ? `Reading ${pages}, most on ${top.label}` : "Reading the site";
  } else {
    headline = `${formatCount(snapshot.visitors)} ${snapshot.visitors === 1 ? "person" : "people"} on ${site.domain} right now`;
    sub = [places, snapshot.pages.length > 0 ? `reading ${pages}` : ""].filter(Boolean).join(", ");
    sub = sub.charAt(0).toUpperCase() + sub.slice(1);
  }

  return {
    site: { name: site.name, domain: site.domain },
    range: RIGHT_NOW,
    section: { title: "Realtime", tab: null, icon: "pulse" },
    live: true,
    headline,
    sub,
    rows,
    hero: { kind: "globe", pins },
  };
}
