/**
 * Closed site health notices, kept in a cookie per site so the server leaves a closed notice out of the page (no flash
 * on load). The cookie holds the keys of the notices closed most recently: a new problem has a new key and shows again.
 */

/** At most this many closed notices are remembered per site; the oldest is forgotten first. */
export const MAX_DISMISSED = 8;
/** A year: long enough that a closed notice stays closed, short enough that a stale cookie goes away. */
export const DISMISS_MAX_AGE_S = 365 * 24 * 3600;

export const dismissCookieName = (siteId: string) => `lb_hide_notice_${siteId.replace(/[^A-Za-z0-9_-]/g, "")}`;

const SEP = "|";

/** The closed notice keys a cookie value holds. Anything unreadable counts as none. */
export function parseDismissed(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(SEP)
    .map((k) => {
      try {
        return decodeURIComponent(k);
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

/** The cookie value once `key` is closed too: newest last, no repeats, at most MAX_DISMISSED. */
export function withDismissed(value: string | null | undefined, key: string): string {
  const keys = [...parseDismissed(value).filter((k) => k !== key), key].slice(-MAX_DISMISSED);
  return keys.map(encodeURIComponent).join(SEP);
}

export const isDismissed = (value: string | null | undefined, key: string) => parseDismissed(value).includes(key);
