import { localFields } from "../timezone";
import { DURATIONS, isPlatform, MAX_NAME, type NewLaunch } from "./types";
import { PLATFORM_INFO } from "./platforms";

export type ParseResult = { ok: true; value: NewLaunch } | { ok: false; error: string };

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const HOUR = 3_600_000;

/**
 * "2026-12-08T09:00" read as a wall-clock time in `timeZone` (what a datetime-local input sends), or null when it is
 * not a valid time. Times a DST jump skips resolve to the instant just after the jump.
 */
export function localDateTime(value: string, timeZone: string): Date | null {
  const m = LOCAL_RE.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // Out-of-range parts (Feb 30, 25:00) would roll over into another day: refuse them.
  const check = new Date(wall);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  // The offset at a guess, then at the corrected instant: two passes settle every zone, DST days included.
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const f = localFields(new Date(t), timeZone);
    t -= Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute) - wall;
  }
  return new Date(t);
}

/** Only http(s) links, so the room and the public recap never render a javascript: or data: URL. */
export function safePostUrl(raw: string): string | null {
  if (raw === "") return "";
  if (raw.length > 500) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The "Start a launch" form, checked. `start` is "now" or a datetime-local value in the site's time zone. */
export function parseLaunchInput(form: Record<string, unknown>, timeZone: string, now: Date = new Date()): ParseResult {
  const str = (k: string) => (typeof form[k] === "string" ? (form[k] as string).trim() : "");
  const platform = str("platform");
  if (!isPlatform(platform)) return { ok: false, error: "Pick where you are launching." };
  const name = str("name") || PLATFORM_INFO[platform].defaultName;
  if (name.length > MAX_NAME) return { ok: false, error: `Keep the name under ${MAX_NAME} characters.` };
  const postUrl = safePostUrl(str("postUrl"));
  if (postUrl === null) return { ok: false, error: "The post link must be a full http:// or https:// address." };
  const hours = Number(str("duration"));
  if (!(DURATIONS as readonly number[]).includes(hours)) return { ok: false, error: "Pick how long the launch lasts." };
  const start = str("start");
  const startsAt = start === "" || start === "now" ? now : localDateTime(start, timeZone);
  if (!startsAt) return { ok: false, error: "The start time is not a valid date and time." };
  // A launch may be added after it began (a post that took off overnight), but not one that is long over.
  if (startsAt.getTime() < now.getTime() - 30 * 24 * HOUR) return { ok: false, error: "The start is more than 30 days ago." };
  if (startsAt.getTime() > now.getTime() + 90 * 24 * HOUR) return { ok: false, error: "The start is more than 90 days away." };
  const goalId = str("goalId") || null;
  return { ok: true, value: { name, platform, postUrl, startsAt, endsAt: new Date(startsAt.getTime() + hours * HOUR), goalId } };
}
