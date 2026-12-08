import { MAX_EXPORT_EVENTS, MAX_SUBJECT_ID, type DeleteCounts, type PrivacyStore, type Subject, type SubjectEvent } from "./types";

/** A subject from untrusted input (`kind` "user" or "visitor", and an id of 1 to 128 characters), or null. */
export function parseSubject(kind: unknown, id: unknown): Subject | null {
  if (kind !== "user" && kind !== "visitor") return null;
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > MAX_SUBJECT_ID) return null;
  return { kind, id: trimmed };
}

export interface SubjectExport {
  subject: Subject;
  site_id: string;
  exported_at: string;
  /** The anonymous ids whose events are included. */
  visitor_ids: string[];
  traits: Record<string, unknown>;
  events: SubjectEvent[];
  /** True when the subject has more than MAX_EXPORT_EVENTS events and only the oldest are included. */
  truncated: boolean;
}

/** Everything stored about a subject on one site. */
export async function exportSubject(store: PrivacyStore, siteId: string, subject: Subject, now: Date, max = MAX_EXPORT_EVENTS): Promise<SubjectExport> {
  const scope = await store.scope(siteId, subject);
  const [events, traits] = await Promise.all([store.events(siteId, scope, max + 1), store.traits(siteId, scope)]);
  return { subject, site_id: siteId, exported_at: now.toISOString(), visitor_ids: scope.visitorIds, traits, events: events.slice(0, max), truncated: events.length > max };
}

/** Starts deleting everything stored about a subject on one site. */
export async function deleteSubject(store: PrivacyStore, siteId: string, subject: Subject): Promise<DeleteCounts> {
  return store.delete(siteId, await store.scope(siteId, subject));
}
