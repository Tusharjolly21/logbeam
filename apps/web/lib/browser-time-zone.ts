import { isValidTimeZone } from "./timezone";
import { modernZone } from "./timezone-names";

/** The viewer's own IANA zone, as their browser reports it, or null when it reports none usable. Browser only. */
export function browserTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Chrome still says "Asia/Calcutta": the current name is what people recognise and what gets saved.
    return tz && isValidTimeZone(tz) ? modernZone(tz) : null;
  } catch {
    return null;
  }
}
