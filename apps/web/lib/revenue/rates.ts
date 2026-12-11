/**
 * Exchange rates, for counting sales in several currencies in one total when the payment provider did
 * not say what a payment is worth in the merchant's currency (see `charged` in props.ts for when it did).
 * Rates are the European Central Bank's daily reference rates, read from Frankfurter (no key needed),
 * so a converted total is close to, not exactly, what the merchant was credited.
 */
export interface ExchangeRates {
  /** The working day the rates are for, YYYY-MM-DD. */
  date: string;
  /** Units of each currency that one US dollar buys. Always holds USD: 1. */
  perUsd: Readonly<Record<string, number>>;
}

/** Where the rates are read from. */
export const RATES_URL = "https://api.frankfurter.dev/v1/latest?base=USD";

/** The ECB publishes once a working day; a few hours of staleness changes nothing. */
const FRESH_MS = 6 * 3_600_000;
/** After a failed read, wait this long before trying again, so a dead service never slows every page. */
const RETRY_MS = 10 * 60_000;
const TIMEOUT_MS = 3_000;

/** `cents` of `from` in `to`, rounded to whole cents; null when either rate is unknown. */
export function convertCents(cents: number, from: string, to: string, rates: ExchangeRates | null): number | null {
  if (from === to) return cents;
  const a = rates?.perUsd[from];
  const b = rates?.perUsd[to];
  if (!a || !b || !(a > 0) || !(b > 0)) return null;
  return Math.round((cents * b) / a);
}

/** Reads a Frankfurter `latest` response; null when it is not one. */
export function parseRates(body: unknown): ExchangeRates | null {
  if (!body || typeof body !== "object") return null;
  const { base, date, rates } = body as { base?: unknown; date?: unknown; rates?: unknown };
  if (base !== "USD" || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !rates || typeof rates !== "object") return null;
  const perUsd: Record<string, number> = { USD: 1 };
  for (const [code, rate] of Object.entries(rates as Record<string, unknown>)) {
    if (/^[A-Z]{3}$/.test(code) && typeof rate === "number" && Number.isFinite(rate) && rate > 0) perUsd[code] = rate;
  }
  return { date, perUsd };
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Fetches the latest rates; null when the service is down, slow or answers something else. */
export async function fetchRates(fetchImpl: Fetch = fetch): Promise<ExchangeRates | null> {
  try {
    const res = await fetchImpl(RATES_URL, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    return parseRates(await res.json());
  } catch {
    return null;
  }
}

/**
 * A rates reader that keeps the last answer for a while: fresh rates for six hours, a failure for ten
 * minutes, the last good rates while a new read fails. Concurrent callers share one read.
 */
export function cachedRates(read: () => Promise<ExchangeRates | null> = fetchRates, now: () => number = Date.now): () => Promise<ExchangeRates | null> {
  let rates: ExchangeRates | null = null;
  let until = 0;
  let pending: Promise<ExchangeRates | null> | null = null;
  return () => {
    if (now() < until) return Promise.resolve(rates);
    pending ??= read()
      .catch(() => null)
      .then((fresh) => {
        if (fresh) rates = fresh;
        until = now() + (fresh ? FRESH_MS : RETRY_MS);
        pending = null;
        return rates;
      });
    return pending;
  };
}

/** Reads exchange rates; null when there are none to use. */
export type RatesSource = () => Promise<ExchangeRates | null>;

/** No conversion: other currencies stay out of totals. */
export const noRates: RatesSource = async () => null;

/** The rates every store in this process shares. */
export const latestRates = cachedRates();
