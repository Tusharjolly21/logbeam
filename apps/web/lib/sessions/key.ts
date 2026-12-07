/** A session in a URL: its start in epoch milliseconds and the visitor id, as `<ms>~<visitorId>`. */
export interface SessionKey {
  start: Date;
  visitorId: string;
}

export const sessionKey = (start: string, visitorId: string) => `${Date.parse(start)}~${visitorId}`;

/** Null for anything that is not a key `sessionKey` could have made. */
export function parseSessionKey(value: string | undefined): SessionKey | null {
  const m = value?.match(/^(\d{1,15})~(.{1,256})$/s);
  if (!m) return null;
  const start = new Date(Number(m[1]));
  return Number.isNaN(start.getTime()) ? null : { start, visitorId: m[2]! };
}
