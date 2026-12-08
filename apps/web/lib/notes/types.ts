/** A note pinned to one day (in the site's time zone) of the site's charts, like "Launched on Product Hunt". */
export interface ChartNote {
  id: string;
  siteId: string;
  /** "YYYY-MM-DD", the day the note is about, in the site's time zone. */
  day: string;
  text: string;
  createdAt: Date;
}

export interface NewNote {
  day: string;
  text: string;
}

export type AddResult = { ok: true; note: ChartNote } | { ok: false; error: "limit" };

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface NoteStore {
  /** Notes with fromDay <= day <= toDay (both "YYYY-MM-DD"), oldest day first, then oldest created. */
  list(siteId: string, fromDay: string, toDay: string): Promise<ChartNote[]>;
  /** Fails past MAX_NOTES_PER_SITE. */
  add(siteId: string, input: NewNote): Promise<AddResult>;
  /** Only deletes a note of this site. Returns whether one was deleted. */
  delete(siteId: string, id: string): Promise<boolean>;
}

export const MAX_NOTES_PER_SITE = 500;
export const MAX_NOTE_LENGTH = 280;
