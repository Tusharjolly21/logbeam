import { randomUUID } from "node:crypto";
import type { SqlClient } from "../sql";
import { MAX_NOTES_PER_SITE, type AddResult, type ChartNote, type NewNote, type NoteStore } from "./types";

interface NoteRow {
  id: string;
  site_id: string;
  day: string;
  text: string;
  created_at: Date;
}

// `day` is selected as text so it stays "YYYY-MM-DD" whatever the server time zone is.
const COLS = "id, site_id, day::text AS day, text, created_at";
const toNote = (r: NoteRow): ChartNote => ({ id: r.id, siteId: r.site_id, day: r.day, text: r.text, createdAt: r.created_at });

/** Table from db/postgres/008_chart_notes.sql. Every statement is parameterized. */
export class PostgresNoteStore implements NoteStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string, fromDay: string, toDay: string): Promise<ChartNote[]> {
    const { rows } = await this.db.query<NoteRow>(
      `SELECT ${COLS} FROM chart_notes WHERE site_id = $1 AND day BETWEEN $2::date AND $3::date ORDER BY day, created_at, id`,
      [siteId, fromDay, toDay],
    );
    return rows.map(toNote);
  }

  /** The limit is checked in the same statement. Two concurrent adds at the limit could both pass, which only bounds size and is fine. */
  async add(siteId: string, input: NewNote): Promise<AddResult> {
    const { rows } = await this.db.query<NoteRow>(
      `INSERT INTO chart_notes (id, site_id, day, text)
       SELECT $1, $2, $3::date, $4
       WHERE (SELECT count(*) FROM chart_notes WHERE site_id = $2) < $5
       RETURNING ${COLS}`,
      [this.newId(), siteId, input.day, input.text, MAX_NOTES_PER_SITE],
    );
    return rows[0] ? { ok: true, note: toNote(rows[0]) } : { ok: false, error: "limit" };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM chart_notes WHERE site_id = $1 AND id = $2", [siteId, id]);
    return (rowCount ?? 0) > 0;
  }
}
