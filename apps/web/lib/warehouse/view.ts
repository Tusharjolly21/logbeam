import { describe } from "./destination";
import type { ExportFormat, Provider, WarehouseExport } from "./types";

export type ExportStatus = "failing" | "exporting" | "waiting";

/** What the settings screen shows of an export: never the secret, the key id's last 4 characters only. */
export interface ExportView {
  provider: Provider;
  /** R2 account id or S3 region, to fill the form again when changing keys. */
  location: string;
  bucket: string;
  prefix: string;
  format: ExportFormat;
  destination: string;
  keyHint: string;
  status: ExportStatus;
  lastExportedDay: string | null;
  lastRunAt: string | null;
  lastError: string | null;
}

export function exportStatus(e: Pick<WarehouseExport, "lastError" | "lastExportedDay">): ExportStatus {
  if (e.lastError) return "failing";
  return e.lastExportedDay ? "exporting" : "waiting";
}

export function toExportView(e: WarehouseExport): ExportView {
  return {
    provider: e.provider,
    location: e.location,
    bucket: e.bucket,
    prefix: e.prefix,
    format: e.format,
    destination: describe(e),
    keyHint: `…${e.accessKeyId.slice(-4)}`,
    status: exportStatus(e),
    lastExportedDay: e.lastExportedDay,
    lastRunAt: e.lastRunAt?.toISOString() ?? null,
    lastError: e.lastError,
  };
}

const FIELDS: [string, string][] = [
  ["secret_access_key", "Secret access key"],
  ["access_key_id", "Access key ID"],
  ["account_id", "Account ID"],
  ["region", "Region"],
  ["bucket", "Bucket"],
  ["prefix", "Folder"],
  ["format", "Format"],
  ["provider", "Storage"],
];

/** parseDestination's messages name API fields ("access_key_id must be..."); the form names its own labels. */
export function exportFormError(error: string): string {
  for (const [field, label] of FIELDS) if (error.startsWith(`${field} `)) return `${label}${error.slice(field.length)}`;
  return error;
}
