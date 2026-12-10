/**
 * Time zones in words people recognise: "India Standard Time (UTC+5:30)" rather than "Asia/Kolkata", and
 * the list behind the time zone picker. Pure and Intl-only, so it runs the same on the server and in the browser.
 */

/** "UTC+5:30", "UTC−8", or "UTC" for no offset, at the instant `at` (offsets move with daylight saving). */
export function zoneOffsetLabel(tz: string, at: Date = new Date()): string {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  // "GMT+05:30" -> "UTC+5:30", "GMT-08:00" -> "UTC−8", "GMT" -> "UTC".
  const m = /^GMT([+-])(\d{2}):(\d{2})$/.exec(name);
  if (!m || (m[2] === "00" && m[3] === "00")) return "UTC";
  const [, sign, hh, mm] = m;
  return `UTC${sign === "-" ? "−" : "+"}${Number(hh)}${mm === "00" ? "" : `:${mm}`}`;
}

/** "India Standard Time", "Central European Standard Time"; "UTC" for UTC itself. */
export function zoneLongName(tz: string, at: Date = new Date()): string {
  if (isUtc(tz)) return "UTC";
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "long" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value;
  // Zones without a name of their own come back as "GMT+05:30": the offset says it better.
  return !name || name.startsWith("GMT") ? zoneOffsetLabel(tz, at) : name;
}

/** The place a zone is named after: "Asia/Kolkata" -> "Kolkata", "America/Argentina/Buenos_Aires" -> "Buenos Aires". */
export function zonePlace(tz: string): string {
  if (isUtc(tz)) return "UTC";
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/** "India Standard Time (UTC+5:30)", or just "UTC". */
export function zoneSummary(tz: string, at: Date = new Date()): string {
  if (isUtc(tz)) return "UTC";
  const long = zoneLongName(tz, at);
  const offset = zoneOffsetLabel(tz, at);
  return long === offset ? offset : `${long} (${offset})`;
}

/**
 * Current names of zones that browsers still report under their old ones (Chrome says "Asia/Calcutta" for India),
 * so people find and see "Kolkata", "Kyiv" and "Ho Chi Minh". Both names are valid; the newer one is stored.
 */
const MODERN: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Thimbu": "Asia/Thimphu",
  "Asia/Ulan_Bator": "Asia/Ulaanbaatar",
  "Asia/Dacca": "Asia/Dhaka",
  "Asia/Macao": "Asia/Macau",
  "Asia/Chongqing": "Asia/Shanghai",
  "Europe/Kiev": "Europe/Kyiv",
  "Europe/Uzhgorod": "Europe/Kyiv",
  "Europe/Zaporozhye": "Europe/Kyiv",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "America/Godthab": "America/Nuuk",
  "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Africa/Asmera": "Africa/Asmara",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Louisville": "America/Kentucky/Louisville",
  "Etc/UTC": "UTC",
  "Etc/GMT": "UTC",
  "GMT": "UTC",
};

/** A zone under its current name: "Asia/Calcutta" -> "Asia/Kolkata". Unknown and current names come back as they are. */
export function modernZone(tz: string): string {
  return MODERN[tz] ?? tz;
}

const isUtc = (tz: string) => tz === "UTC" || tz === "Etc/UTC" || tz === "Etc/GMT" || tz === "GMT";

/** The canonical id of a zone, so aliases compare equal ("Asia/Calcutta" and "Asia/Kolkata"). */
function canonical(tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return tz;
  }
}

/** Whether two zone ids name the same zone, aliases included. */
export function sameZone(a: string, b: string): boolean {
  return a === b || canonical(a) === canonical(b) || (isUtc(a) && isUtc(b));
}

/** How far `tz` is ahead of UTC at `at`, in minutes. */
export function zoneOffsetMinutes(tz: string, at: Date = new Date()): number {
  const m = /^UTC([+−])(\d+)(?::(\d{2}))?$/.exec(zoneOffsetLabel(tz, at));
  if (!m) return 0;
  const minutes = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === "−" ? -minutes : minutes;
}

/**
 * "5 hours 30 minutes behind", "3 hours ahead": how a site's clock sits against the viewer's, in words.
 * Null when they show the same time.
 */
export function clockGap(siteTz: string, viewerTz: string, at: Date = new Date()): string | null {
  const diff = zoneOffsetMinutes(siteTz, at) - zoneOffsetMinutes(viewerTz, at);
  if (diff === 0) return null;
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const parts = [h ? `${h} hour${h === 1 ? "" : "s"}` : "", m ? `${m} minutes` : ""].filter(Boolean).join(" ");
  return `${parts} ${diff < 0 ? "behind" : "ahead of"}`;
}

export interface ZoneOption {
  value: string;
  label: string;
  hint: string;
}

/**
 * Every zone `ids` names, as picker options: "Kolkata" with "India Standard Time · UTC+5:30" under it, ordered
 * west to east and by place within one offset, UTC first. `extra` (the viewer's own zone) is added when the
 * runtime's list leaves it out, which happens with aliases such as Asia/Calcutta.
 */
export function zoneOptions(ids: readonly string[], at: Date = new Date(), extra: readonly string[] = []): ZoneOption[] {
  const listed = ids.map(modernZone);
  const added = extra.map(modernZone).filter((z) => !listed.some((id) => sameZone(id, z)));
  const all = [...new Set([...listed, ...added])].filter((z) => !isUtc(z));
  const rows = all.map((tz) => ({ tz, offset: zoneOffsetMinutes(tz, at), place: zonePlace(tz) }));
  rows.sort((a, b) => a.offset - b.offset || a.place.localeCompare(b.place) || a.tz.localeCompare(b.tz));
  return [
    { value: "UTC", label: "UTC", hint: "Coordinated Universal Time · UTC" },
    ...rows.map(({ tz, place }) => ({ value: tz, label: place, hint: `${zoneLongName(tz, at)} · ${zoneOffsetLabel(tz, at)}` })),
  ];
}
