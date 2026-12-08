/**
 * Privacy requests: hand one person, or one anonymous visitor, their stored data, or delete it.
 *
 * A "user" subject is a site's own user id: every anonymous id identify() linked to it (lib/persons), the
 * "user:<id>" id of its server events, and any event carrying that user id. A "visitor" subject is one
 * anonymous id (logbeam.visitorId() in the browser): only that device's events and its link.
 */
export type Subject = { kind: "user"; id: string } | { kind: "visitor"; id: string };

/** The anonymous ids and user id whose events belong to a subject, worked out before anything is read or deleted. */
export interface SubjectScope {
  visitorIds: string[];
  /** Set for a user subject: events carrying it count too, and so do its traits. */
  userId: string | null;
}

/** One stored event, as a data subject receives it: every column except the site id. */
export interface SubjectEvent {
  event_id: string;
  ts: string;
  type: string;
  name: string;
  host: string;
  path: string;
  referrer: string;
  utm: Record<string, string>;
  country: string;
  device: string;
  browser: string;
  os: string;
  visitor_id: string;
  session_id: string;
  user_id: string;
  props: Record<string, unknown>;
}

export interface DeleteCounts {
  events: number;
  links: number;
  traits: number;
}

export interface PrivacyStore {
  scope(siteId: string, subject: Subject): Promise<SubjectScope>;
  /** Oldest first, retried events once, at most `limit`. */
  events(siteId: string, scope: SubjectScope, limit: number): Promise<SubjectEvent[]>;
  traits(siteId: string, scope: SubjectScope): Promise<Record<string, unknown>>;
  /** Starts deleting the scope's events, device links and traits. Returns what matched; rows go in the background. */
  delete(siteId: string, scope: SubjectScope): Promise<DeleteCounts>;
}

/** An export holds at most this many events; past it, `truncated` is true. */
export const MAX_EXPORT_EVENTS = 100_000;
export const MAX_SUBJECT_ID = 128;
