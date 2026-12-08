import type { Filter } from "../stats/filters";

/** A named set of report filters on one site, shared with the whole workspace. */
export interface Segment {
  id: string;
  siteId: string;
  name: string;
  /** Never empty. */
  filters: Filter[];
  createdAt: Date;
}

export interface NewSegment {
  name: string;
  filters: Filter[];
}

export type SaveSegmentResult = { ok: true; segment: Segment } | { ok: false; error: "limit" | "name_taken" };

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface SegmentStore {
  /** The site's segments by name, ignoring case. */
  list(siteId: string): Promise<Segment[]>;
  /** Fails past MAX_SEGMENTS_PER_SITE, or when the site has a segment of that name in any case. */
  add(siteId: string, input: NewSegment): Promise<SaveSegmentResult>;
  /** Only deletes a segment of this site. Returns whether one was deleted. */
  delete(siteId: string, id: string): Promise<boolean>;
}

export const MAX_SEGMENTS_PER_SITE = 50;
export const MAX_SEGMENT_NAME = 60;
