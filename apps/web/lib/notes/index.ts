import "server-only";
import { withPublicDemo } from "../demo/public-demo";
import { poolFor } from "../db";
import { withDemoNotes } from "./demo";
import { MemoryNoteStore } from "./memory-store";
import { PostgresNoteStore } from "./postgres-store";
import type { NoteStore } from "./types";

export type { AddResult, ChartNote, NewNote, NoteStore } from "./types";
export { MAX_NOTES_PER_SITE, MAX_NOTE_LENGTH } from "./types";

const g = globalThis as { __logbeamNotes?: NoteStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/008_chart_notes.sql); in memory with sample notes in demo mode. */
export function getNoteStore(env: NodeJS.ProcessEnv = process.env): NoteStore {
  if (g.__logbeamNotes) return g.__logbeamNotes;
  if (env.DATABASE_URL) g.__logbeamNotes = withPublicDemo<NoteStore>(new PostgresNoteStore(poolFor(env.DATABASE_URL)), () => withDemoNotes(new MemoryNoteStore()), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamNotes = withDemoNotes(new MemoryNoteStore());
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamNotes;
}
