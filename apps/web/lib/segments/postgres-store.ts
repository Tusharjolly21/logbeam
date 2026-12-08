import { randomUUID } from "node:crypto";
import type { SqlClient } from "../sql";
import { filtersToQuery, queryToFilters } from "./query";
import { MAX_SEGMENTS_PER_SITE, type NewSegment, type SaveSegmentResult, type Segment, type SegmentStore } from "./types";

interface SegmentRow {
  id: string;
  site_id: string;
  name: string;
  filters: string;
  created_at: Date;
}

const COLS = "id, site_id, name, filters, created_at";
const toSegment = (r: SegmentRow): Segment => ({
  id: r.id,
  siteId: r.site_id,
  name: r.name,
  filters: queryToFilters(r.filters),
  createdAt: r.created_at,
});

/** Table from db/postgres/028_segments.sql. Every statement is parameterized. */
export class PostgresSegmentStore implements SegmentStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newId: () => string = randomUUID,
  ) {}

  /** Segments whose stored filters no longer read as any filter (a dimension was removed) are left out. */
  async list(siteId: string): Promise<Segment[]> {
    const { rows } = await this.db.query<SegmentRow>(`SELECT ${COLS} FROM segments WHERE site_id = $1 ORDER BY lower(name), id`, [siteId]);
    return rows.map(toSegment).filter((s) => s.filters.length > 0);
  }

  /** The limit is checked in the same statement; two concurrent adds at the limit could both pass, which only bounds size. */
  async add(siteId: string, input: NewSegment): Promise<SaveSegmentResult> {
    const { rows } = await this.db.query<SegmentRow>(
      `INSERT INTO segments (id, site_id, name, filters)
       SELECT $1, $2, $3, $4
       WHERE (SELECT count(*) FROM segments WHERE site_id = $2) < $5
       ON CONFLICT DO NOTHING
       RETURNING ${COLS}`,
      [this.newId(), siteId, input.name, filtersToQuery(input.filters), MAX_SEGMENTS_PER_SITE],
    );
    if (rows[0]) return { ok: true, segment: toSegment(rows[0]) };
    const taken = await this.db.query("SELECT 1 FROM segments WHERE site_id = $1 AND lower(name) = lower($2)", [siteId, input.name]);
    return {
      ok: false,
      error: (taken.rowCount ?? 0) > 0 ? "name_taken" : "limit",
    };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM segments WHERE site_id = $1 AND id = $2", [siteId, id]);
    return (rowCount ?? 0) > 0;
  }
}
