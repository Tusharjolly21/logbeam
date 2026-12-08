/**
 * Warehouse export (lib/warehouse): each night ClickHouse itself writes a site's events of each finished UTC day
 * to the customer's bucket with its s3() table function, so no event passes through LogBeam's own servers.
 * Files land at <prefix>/site=<site id>/date=<YYYY-MM-DD>/events.parquet (or .jsonl.gz), the Hive layout
 * BigQuery, Snowflake, Athena and DuckDB read as partitions. Writing a day again replaces its file.
 */
export type Provider = "r2" | "s3" | "gcs";
export type ExportFormat = "parquet" | "jsonl";

export interface Destination {
  provider: Provider;
  /** R2 account id (32 hex), S3 region (e.g. eu-central-1), or "" for GCS. */
  location: string;
  bucket: string;
  /** Folder inside the bucket, "" for its root. No leading or trailing slash. */
  prefix: string;
  format: ExportFormat;
  accessKeyId: string;
}

export interface WarehouseExport extends Destination {
  siteId: string;
  secretSealed: string;
  createdAt: Date;
  /** Last UTC day written, YYYY-MM-DD; null before the first file. */
  lastExportedDay: string | null;
  lastRunAt: Date | null;
  lastError: string | null;
}

export interface WarehouseStore {
  get(siteId: string): Promise<WarehouseExport | null>;
  listAll(): Promise<WarehouseExport[]>;
  /**
   * Sets up or replaces a site's export and clears its error. New keys for the same place keep how far it got;
   * a new place (provider, account or region, bucket, prefix or format) starts again from yesterday.
   */
  save(siteId: string, destination: Destination, secretSealed: string): Promise<WarehouseExport>;
  markExported(siteId: string, day: string, at: Date): Promise<void>;
  markFailed(siteId: string, error: string, at: Date): Promise<void>;
  /** Stops the site's export (from the dashboard; tokens never delete). Files already written stay in the bucket. */
  remove(siteId: string): Promise<boolean>;
}

/** Days a new or stalled export catches up on at most; older days are left out. */
export const MAX_CATCHUP_DAYS = 7;
/** Files one hourly run writes at most, over every site, so it ends well inside its time limit; the next hour goes on. */
export const MAX_FILES_PER_RUN = 50;
