/** Tools whose raw event exports LogBeam can import (services/importd reads them). */
export const IMPORT_SOURCES = ["umami", "posthog"] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];

export const isImportSource = (v: unknown): v is ImportSource => typeof v === "string" && (IMPORT_SOURCES as readonly string[]).includes(v);

/**
 * awaiting_upload: created, token handed out, no file yet. running: importd is reading the upload.
 * done / failed: finished (a failed import may have stored part of the file, so it can be undone).
 * undoing: its events are being deleted. undone: deleted.
 */
export type ImportStatus = "awaiting_upload" | "running" | "done" | "failed" | "undoing" | "undone";

export interface SiteImport {
  id: string;
  siteId: string;
  source: ImportSource;
  status: ImportStatus;
  fileName: string;
  createdBy: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  rowsRead: number;
  rowsImported: number;
  /** Rows with no LogBeam meaning (performance beacons, autocapture clicks, broken lines). */
  rowsSkipped: number;
  /** Rows on or after the day LogBeam started collecting for the site, left out so nothing counts twice. */
  rowsOverlap: number;
  cutoff: Date | null;
  firstTs: Date | null;
  lastTs: Date | null;
  error: string | null;
}

export interface NewImport {
  id: string;
  siteId: string;
  source: ImportSource;
  createdBy: string | null;
}

/** site_imports (db/postgres/024_site_imports.sql). importd writes the progress; the web app the rest. */
export interface ImportStore {
  create(input: NewImport): Promise<SiteImport>;
  /** Newest first. */
  list(siteId: string, limit: number): Promise<SiteImport[]>;
  get(siteId: string, id: string): Promise<SiteImport | null>;
  /** Whether an import of the site is running and started after `startedAfter` (older ones are stuck). */
  hasRunning(siteId: string, startedAfter: Date): Promise<boolean>;
  /**
   * Moves the import to undoing and returns it, unless it is running and started after `stuckBefore`
   * (still importing) or already undone; then returns null. An upload that has not started yet can no
   * longer start once this returns, because importd only claims imports awaiting their upload.
   */
  beginUndo(siteId: string, id: string, stuckBefore: Date): Promise<SiteImport | null>;
  finishUndo(siteId: string, id: string): Promise<void>;
}

/** Deletes the events an import stored (events.import_id, db/clickhouse/003_events_import_id.sql). */
export interface ImportedEventRemover {
  removeImport(siteId: string, importId: string): Promise<void>;
}
