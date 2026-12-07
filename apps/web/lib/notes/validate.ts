import { MAX_NOTE_LENGTH, MAX_NOTES_PER_SITE, type NewNote } from "./types";

export type NoteInputResult = { ok: true; value: NewNote } | { ok: false; error: string };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day like "2026-12-05" (rejects "2026-02-30"). */
export function isDay(value: string): boolean {
  if (!DAY_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Validates the "new note" form. Returns user-facing error messages. */
export function parseNoteInput(input: { day?: unknown; text?: unknown }): NoteInputResult {
  const day = typeof input.day === "string" ? input.day.trim() : "";
  const text = typeof input.text === "string" ? input.text.trim().replace(/\s+/g, " ") : "";
  if (!isDay(day)) return { ok: false, error: "Pick a day." };
  if (!text) return { ok: false, error: "Write what happened that day." };
  if (text.length > MAX_NOTE_LENGTH) return { ok: false, error: `A note can be at most ${MAX_NOTE_LENGTH} characters.` };
  return { ok: true, value: { day, text } };
}

/** What to tell someone whose note the store refused (it only refuses past the limit). */
export const NOTE_LIMIT_ERROR = `A site can have at most ${MAX_NOTES_PER_SITE} notes. Delete one first.`;
