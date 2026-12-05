import { validateProps, type Validation } from "./event";

export type RevenueEventType = "purchase" | "refund";

/** A purchase or refund sent by a site's own server. Amounts are integer minor units (cents). */
export interface IncomingRevenueEvent {
  type: RevenueEventType;
  /** The shop's order id. With `type` and `refund_id` it makes the event unique, so retries never double count. */
  order_id: string;
  /** Tells several refunds of one order apart. Omit when an order is refunded at most once. */
  refund_id?: string;
  amount_cents: number;
  /** ISO 4217 code, upper-cased on the way in. */
  currency: string;
  /** The browser's anonymous id (product mode), which ties the payment to the visits before it. */
  anonymous_id?: string;
  user_id?: string;
  /** ISO 8601 time of the payment, for backfills. Defaults to when the event arrives. */
  occurred_at?: string;
  /** Extra details, stored with the event. `amount_cents`, `currency` and `order_id` are reserved. */
  props?: Record<string, unknown>;
}

export const REVENUE_LIMITS = {
  maxEventsPerBatch: 100,
  maxIdLength: 128,
  /** Largest amount accepted per event: 1 billion in major units. */
  maxAmountCents: 100_000_000_000,
  /** How far back `occurred_at` may reach. */
  maxBackfillDays: 90,
  /** Clock skew tolerated for `occurred_at` in the future. */
  maxFutureMs: 5 * 60_000,
} as const;

const CURRENCY_RE = /^[A-Za-z]{3}$/;
const RESERVED_PROPS = ["amount_cents", "currency", "order_id"];

function idField(e: Record<string, unknown>, key: string, required: boolean): string | null {
  const v = e[key];
  if (v === undefined) return required ? `missing ${key}` : null;
  return typeof v === "string" && v.length > 0 && v.length <= REVENUE_LIMITS.maxIdLength ? null : `invalid ${key}`;
}

export function validateRevenueEvent(input: unknown, now: Date): Validation<IncomingRevenueEvent> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, error: "event must be an object" };
  const e = input as Record<string, unknown>;
  if (e.type !== "purchase" && e.type !== "refund") return { ok: false, error: "type must be purchase or refund" };
  for (const [key, required] of [["order_id", true], ["refund_id", false], ["anonymous_id", false], ["user_id", false]] as const) {
    const err = idField(e, key, required);
    if (err) return { ok: false, error: err };
  }
  const amount = e.amount_cents;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0 || amount > REVENUE_LIMITS.maxAmountCents)
    return { ok: false, error: "amount_cents must be a whole number of cents, 0 or more" };
  if (e.type === "refund" && amount === 0) return { ok: false, error: "a refund needs an amount above 0" };
  if (typeof e.currency !== "string" || !CURRENCY_RE.test(e.currency)) return { ok: false, error: "currency must be a 3-letter ISO code like USD" };
  if (e.occurred_at !== undefined) {
    const t = typeof e.occurred_at === "string" ? Date.parse(e.occurred_at) : NaN;
    if (Number.isNaN(t)) return { ok: false, error: "occurred_at must be an ISO 8601 time" };
    if (t > now.getTime() + REVENUE_LIMITS.maxFutureMs) return { ok: false, error: "occurred_at is in the future" };
    if (t < now.getTime() - REVENUE_LIMITS.maxBackfillDays * 86_400_000) return { ok: false, error: `occurred_at is more than ${REVENUE_LIMITS.maxBackfillDays} days ago` };
  }
  if (e.props !== undefined) {
    if (typeof e.props !== "object" || e.props === null || Array.isArray(e.props)) return { ok: false, error: "props must be an object" };
    const err = validateProps(e.props as Record<string, unknown>);
    if (err) return { ok: false, error: `props: ${err}` };
  }
  if (JSON.stringify(e).length > 16 * 1024) return { ok: false, error: "event too large" };
  return { ok: true, value: { ...(e as unknown as IncomingRevenueEvent), currency: e.currency.toUpperCase() } };
}

export function validateRevenueBatch(input: unknown, now: Date): Validation<{ events: IncomingRevenueEvent[] }> {
  if (typeof input !== "object" || input === null) return { ok: false, error: "body must be an object" };
  const b = input as Record<string, unknown>;
  if (!Array.isArray(b.events) || b.events.length === 0) return { ok: false, error: "events must be a non-empty array" };
  if (b.events.length > REVENUE_LIMITS.maxEventsPerBatch) return { ok: false, error: "too many events" };
  const events: IncomingRevenueEvent[] = [];
  for (const [i, raw] of b.events.entries()) {
    const r = validateRevenueEvent(raw, now);
    if (!r.ok) return { ok: false, error: `events[${i}]: ${r.error}` };
    events.push(r.value);
  }
  return { ok: true, value: { events } };
}

/** Properties stored with the event: the caller's extras first, so the reserved keys always win. */
export function revenueProps(e: IncomingRevenueEvent): Record<string, unknown> {
  const extras = Object.fromEntries(Object.entries(e.props ?? {}).filter(([k]) => !RESERVED_PROPS.includes(k)));
  return { ...extras, amount_cents: e.amount_cents, currency: e.currency, order_id: e.order_id };
}

/**
 * A UUID derived from the site, type, order and refund ids. The same payment sent twice gets
 * the same id, so ClickHouse and the dashboard count it once.
 */
export async function revenueEventId(siteId: string, e: Pick<IncomingRevenueEvent, "type" | "order_id" | "refund_id">): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(["revenue", siteId, e.type, e.order_id, e.refund_id ?? ""]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data)).slice(0, 16);
  hash[6] = (hash[6]! & 0x0f) | 0x40; // version 4 layout, so it passes the same UUID check as client ids
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
