-- Warehouse export: each night ClickHouse writes the site's events of each finished UTC day as one file to
-- the customer's own bucket (Cloudflare R2, Amazon S3 or Google Cloud Storage), as Parquet or gzipped JSON lines,
-- at <prefix>/site=<site id>/date=<YYYY-MM-DD>/events.<ext>. See apps/web/lib/warehouse. One export per site.
-- The secret access key is sealed with LOGBEAM_SECRETS_KEY (AES-256-GCM).
CREATE TABLE IF NOT EXISTS site_warehouse_exports (
  site_id            text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  provider           text NOT NULL CHECK (provider IN ('r2', 's3', 'gcs')),
  -- R2 account id, S3 region, or '' for GCS: with provider, the only part of the address that varies.
  location           text NOT NULL DEFAULT '',
  bucket             text NOT NULL,
  prefix             text NOT NULL DEFAULT '',
  format             text NOT NULL CHECK (format IN ('parquet', 'jsonl')),
  access_key_id      text NOT NULL,
  secret_sealed      text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  -- The last UTC day written; the next run starts the day after. Null before the first file.
  last_exported_day  date,
  last_run_at        timestamptz,
  -- Why the last run stopped, shown to the customer; null after a good run.
  last_error         text
);
