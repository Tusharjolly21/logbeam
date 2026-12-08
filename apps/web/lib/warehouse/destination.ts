import type { Destination, ExportFormat, Provider } from "./types";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const R2_ACCOUNT = /^[0-9a-f]{32}$/;
const S3_REGION = /^[a-z]{2}(-gov)?-[a-z]+-\d$/;
/** S3 bucket rules, without dots: a dotted bucket breaks TLS on virtual-hosted addresses. */
const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const PREFIX = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*$/;
const KEY_ID = /^[A-Za-z0-9]{16,128}$/;
const SECRET = /^[A-Za-z0-9/+=]{16,128}$/;

export interface DestinationInput extends Destination {
  secretAccessKey: string;
}

/**
 * A destination from untrusted input. Only Cloudflare R2, Amazon S3 and Google Cloud Storage addresses can be
 * built, from an account id, region or nothing: ClickHouse makes the request, so a free-form URL would let a
 * customer point it at any server. Every part is checked against a strict character set, because the address
 * and keys go into the s3() call as text.
 */
export function parseDestination(body: Record<string, unknown>): Parsed<DestinationInput> {
  const s = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");
  const provider = s("provider") as Provider;
  if (provider !== "r2" && provider !== "s3" && provider !== "gcs") return { ok: false, error: 'provider must be "r2", "s3" or "gcs".' };
  let location = "";
  if (provider === "r2") {
    location = s("account_id").toLowerCase();
    if (!R2_ACCOUNT.test(location)) return { ok: false, error: "account_id must be your Cloudflare account id (32 letters and digits)." };
  } else if (provider === "s3") {
    location = s("region").toLowerCase();
    if (!S3_REGION.test(location)) return { ok: false, error: "region must be an AWS region such as eu-central-1." };
  }
  const bucket = s("bucket");
  if (!BUCKET.test(bucket) || bucket.includes("--")) return { ok: false, error: "bucket must be 3 to 63 lowercase letters, digits or dashes." };
  const prefix = s("prefix").replace(/^\/+|\/+$/g, "");
  if (prefix && (prefix.length > 200 || !PREFIX.test(prefix) || prefix.split("/").some((p) => p === "." || p === ".."))) {
    return { ok: false, error: "prefix may hold letters, digits, -, _, . and / between folders, up to 200 characters." };
  }
  const format = (s("format") || "parquet") as ExportFormat;
  if (format !== "parquet" && format !== "jsonl") return { ok: false, error: 'format must be "parquet" or "jsonl".' };
  const accessKeyId = s("access_key_id");
  if (!KEY_ID.test(accessKeyId)) return { ok: false, error: "access_key_id must be 16 to 128 letters and digits." };
  const secretAccessKey = s("secret_access_key");
  if (!SECRET.test(secretAccessKey)) return { ok: false, error: "secret_access_key must be 16 to 128 characters of letters, digits, /, + or =." };
  return { ok: true, value: { provider, location, bucket, prefix, format, accessKeyId, secretAccessKey } };
}

const SITE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** https address of an object in the destination's bucket. `key` is built by LogBeam, never taken from input. */
export function objectUrl(d: Pick<Destination, "provider" | "location" | "bucket">, key: string): string {
  switch (d.provider) {
    case "r2":
      return `https://${d.location}.r2.cloudflarestorage.com/${d.bucket}/${key}`;
    case "s3":
      return `https://${d.bucket}.s3.${d.location}.amazonaws.com/${key}`;
    case "gcs":
      return `https://storage.googleapis.com/${d.bucket}/${key}`;
  }
}

const join = (prefix: string, rest: string) => (prefix ? `${prefix}/${rest}` : rest);

/** Object key of one site's day. */
export function dayKey(d: Pick<Destination, "prefix" | "format">, siteId: string, day: string): string {
  if (!SITE_ID.test(siteId) || !DAY.test(day)) throw new Error("bad site id or day");
  return join(d.prefix, `site=${siteId}/date=${day}/events.${d.format === "parquet" ? "parquet" : "jsonl.gz"}`);
}

/** Object key of the small file written to check a new destination's keys. */
export const checkKey = (d: Pick<Destination, "prefix">) => join(d.prefix, "_logbeam/check.jsonl");

/** Where the files go, for lists: never the keys. */
export function describe(d: Destination): string {
  return objectUrl(d, d.prefix ? `${d.prefix}/` : "");
}
