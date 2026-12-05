import { randomUUID } from "node:crypto";
import { MAX_NOTES_PER_SITE, type AddResult, type ChartNote, type NewNote, type NoteStore } from "./types";

/** Process-local store for tests and demo mode. Notes are lost on restart. */
export class MemoryNoteStore implements NoteStore {
  private readonly notes: ChartNote[] = [];
  constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string, fromDay: string, toDay: string): Promise<ChartNote[]> {
    return this.notes
      .filter((n) => n.siteId === siteId && n.day >= fromDay && n.day <= toDay)
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.createdAt.getTime() - b.createdAt.getTime()))
      .map((n) => ({ ...n }));
  }

  async add(siteId: string, input: NewNote): Promise<AddResult> {
    if (this.notes.filter((n) => n.siteId === siteId).length >= MAX_NOTES_PER_SITE) return { ok: false, error: "limit" };
    const note: ChartNote = { id: this.newId(), siteId, day: input.day, text: input.text, createdAt: this.now() };
    this.notes.push(note);
    return { ok: true, note: { ...note } };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const i = this.notes.findIndex((n) => n.siteId === siteId && n.id === id);
    if (i < 0) return false;
    this.notes.splice(i, 1);
    return true;
  }
}
