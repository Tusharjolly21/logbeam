import type { SqlClient } from "../sql";
import type { ImportSource, ImportStatus, ImportStore, NewImport, SiteImport } from "./types";

interface Row {
  id: string;
  site_id: string;
  source: ImportSource;
  status: ImportStatus;
  file_name: string;
  created_by: string | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
  rows_read: string | number;
  rows_imported: string | number;
  rows_skipped: string | number;
  rows_overlap: string | number;
  cutoff: Date | null;
  first_ts: Date | null;
  last_ts: Date | null;
  error: string | null;
}

const COLUMNS =
  "id, site_id, source, status, file_name, created_by, created_at, started_at, finished_at, rows_read, rows_imported, rows_skipped, rows_overlap, cutoff, first_ts, last_ts, error";

// bigint arrives as a string from node-postgres; counts stay far below 2^53.
const toImport = (r: Row): SiteImport => ({
  id: r.id,
  siteId: r.site_id,
  source: r.source,
  status: r.status,
  fileName: r.file_name,
  createdBy: r.created_by,
  createdAt: r.created_at,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  rowsRead: Number(r.rows_read),
  rowsImported: Number(r.rows_imported),
  rowsSkipped: Number(r.rows_skipped),
  rowsOverlap: Number(r.rows_overlap),
  cutoff: r.cutoff,
  firstTs: r.first_ts,
  lastTs: r.last_ts,
  error: r.error,
});

/** site_imports from db/postgres/024_site_imports.sql. Every statement is parameterized. */
export class PostgresImportStore implements ImportStore {
  constructor(private readonly db: SqlClient) {}

  async create(input: NewImport): Promise<SiteImport> {
    const { rows } = await this.db.query<Row>(
      `INSERT INTO site_imports (id, site_id, source, created_by) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [input.id, input.siteId, input.source, input.createdBy],
    );
    return toImport(rows[0]!);
  }

  async list(siteId: string, limit: number): Promise<SiteImport[]> {
    const { rows } = await this.db.query<Row>(`SELECT ${COLUMNS} FROM site_imports WHERE site_id = $1 ORDER BY created_at DESC, id LIMIT $2`, [siteId, limit]);
    return rows.map(toImport);
  }

  async get(siteId: string, id: string): Promise<SiteImport | null> {
    const { rows } = await this.db.query<Row>(`SELECT ${COLUMNS} FROM site_imports WHERE site_id = $1 AND id = $2`, [siteId, id]);
    return rows[0] ? toImport(rows[0]) : null;
  }

  async hasRunning(siteId: string, startedAfter: Date): Promise<boolean> {
    const { rows } = await this.db.query<{ n: number }>(
      "SELECT 1 AS n FROM site_imports WHERE site_id = $1 AND status = 'running' AND started_at > $2 LIMIT 1",
      [siteId, startedAfter],
    );
    return rows.length > 0;
  }

  /** One statement, so a concurrent claim by importd and an undo cannot both win. */
  async beginUndo(siteId: string, id: string, stuckBefore: Date): Promise<SiteImport | null> {
    const { rows } = await this.db.query<Row>(
      `UPDATE site_imports SET status = 'undoing'
       WHERE site_id = $1 AND id = $2
         AND (status IN ('awaiting_upload', 'done', 'failed', 'undoing') OR (status = 'running' AND started_at < $3))
       RETURNING ${COLUMNS}`,
      [siteId, id, stuckBefore],
    );
    return rows[0] ? toImport(rows[0]) : null;
  }

  async finishUndo(siteId: string, id: string): Promise<void> {
    await this.db.query("UPDATE site_imports SET status = 'undone', finished_at = now() WHERE site_id = $1 AND id = $2 AND status = 'undoing'", [siteId, id]);
  }
}
