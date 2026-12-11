import { describe, expect, it, vi } from "vitest";
import { cachedRates, convertCents, fetchRates, parseRates, RATES_URL, type ExchangeRates } from "./rates";

const RATES: ExchangeRates = { date: "2026-12-10", perUsd: { USD: 1, INR: 92.78, EUR: 0.95 } };

describe("convertCents", () => {
  it("converts through the dollar and rounds to whole cents", () => {
    expect(convertCents(349_900, "INR", "USD", RATES)).toBe(3_771);
    expect(convertCents(10_000, "USD", "EUR", RATES)).toBe(9_500);
    expect(convertCents(950, "EUR", "INR", RATES)).toBe(92_780);
  });

  it("keeps the same currency as is, even without rates", () => {
    expect(convertCents(123, "JPY", "JPY", null)).toBe(123);
  });

  it("gives null for a currency the rates lack, or without rates", () => {
    expect(convertCents(100, "XTS", "USD", RATES)).toBeNull();
    expect(convertCents(100, "INR", "USD", null)).toBeNull();
  });
});

describe("parseRates", () => {
  it("reads a Frankfurter answer and always knows the dollar", () => {
    expect(parseRates({ amount: 1, base: "USD", date: "2026-12-10", rates: { INR: 92.78, EUR: 0.95 } })).toEqual(RATES);
  });

  it("drops bad entries and refuses another base or a bad date", () => {
    expect(parseRates({ base: "USD", date: "2026-12-10", rates: { INR: 92.78, bad: 1, EUR: -1, GBP: "0.8" } })?.perUsd).toEqual({ USD: 1, INR: 92.78 });
    expect(parseRates({ base: "EUR", date: "2026-12-10", rates: {} })).toBeNull();
    expect(parseRates({ base: "USD", date: "yesterday", rates: {} })).toBeNull();
    expect(parseRates(null)).toBeNull();
  });
});

describe("fetchRates", () => {
  it("asks Frankfurter for dollar rates", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ amount: 1, base: "USD", date: "2026-12-10", rates: { INR: 92.78, EUR: 0.95 } })));
    expect(await fetchRates(f)).toEqual(RATES);
    expect(f).toHaveBeenCalledWith(RATES_URL, expect.anything());
  });

  it("gives null when the service fails or answers badly", async () => {
    expect(await fetchRates(async () => new Response("down", { status: 503 }))).toBeNull();
    expect(await fetchRates(async () => new Response("not json"))).toBeNull();
    expect(await fetchRates(async () => Promise.reject(new Error("offline")))).toBeNull();
  });
});

describe("cachedRates", () => {
  it("reads once for many callers and keeps fresh rates for hours", async () => {
    let t = 0;
    const read = vi.fn(async () => RATES);
    const rates = cachedRates(read, () => t);
    expect(await Promise.all([rates(), rates()])).toEqual([RATES, RATES]);
    t += 5 * 3_600_000;
    await rates();
    expect(read).toHaveBeenCalledTimes(1);
    t += 2 * 3_600_000;
    await rates();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("keeps the last good rates through a failure and waits before trying again", async () => {
    let t = 0;
    const answers: (ExchangeRates | null)[] = [RATES, null, null];
    const read = vi.fn(async () => answers.shift() ?? null);
    const rates = cachedRates(read, () => t);
    await rates();
    t += 7 * 3_600_000;
    expect(await rates()).toEqual(RATES);
    t += 5 * 60_000;
    expect(await rates()).toEqual(RATES);
    expect(read).toHaveBeenCalledTimes(2);
    t += 6 * 60_000;
    await rates();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("gives null until a read ever works", async () => {
    expect(await cachedRates(async () => null, () => 0)()).toBeNull();
  });
});
