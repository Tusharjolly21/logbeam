/** What every payment provider plugs into POST /v1/webhooks/<provider>/<id>. */

/** A revenue event before validation (see validateRevenueEvent), or the reason it is skipped. */
export type ProviderEvent = { ok: true; event: Record<string, unknown> } | { ok: false; ignored: string };

export type SignatureResult = { ok: true } | { ok: false; reason: string };

export interface WebhookProvider {
  /** Proves the delivery came from the provider, signed with the site's secret, and is recent. */
  verify(secret: string, headers: Headers, rawBody: string, now: Date): Promise<SignatureResult>;
  /** Turns a verified delivery into a purchase or refund, or says why it is skipped. */
  map(body: unknown): ProviderEvent;
}

/**
 * The checkout metadata key that carries the browser's id, from `logbeam("visitorId")`.
 * The same key for every provider, so a site that switches provider keeps its checkout code.
 */
export const VISITOR_METADATA_KEY = "logbeam_visitor_id";

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

/** The visitor id from the first metadata object that has one. */
export function visitorFromMetadata(...metadata: unknown[]): string | undefined {
  for (const m of metadata) {
    const id = isObj(m) ? str(m[VISITOR_METADATA_KEY]) : undefined;
    if (id) return id;
  }
  return undefined;
}
