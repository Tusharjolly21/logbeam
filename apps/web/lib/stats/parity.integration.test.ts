import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { noRates } from "../revenue/rates";
import { demoEvents } from "./demo";
import { DIMENSIONS } from "./dimensions";
import type { Filter } from "./filters";
import { MemoryStats, type StoredEvent } from "./memory";
import { problemsReport } from "./problems";
import { VISITOR_SORTS } from "./visitor-sort";
import { ATTRIBUTION_BYS } from "../revenue/types";

/**
 * Runs ClickHouseStats and MemoryStats on the same events and requires the same answers.
 * Needs a throwaway ClickHouse server: it drops and recreates logbeam.events.
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI sets it (a ClickHouse service in .github/workflows/ci.yml); skipped locally when it is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const now = new Date("2026-12-04T15:30:00Z");
const SITE = "demo";
const FUNNEL_SITE = "funnels";
const CHECKOUT_SITE = "checkout";

/** Buyers coming back from payment checkouts, next to real sources, so the checkout fold is checked in SQL too. */
function checkoutEvents(): StoredEvent[] {
  const base = { site_id: CHECKOUT_SITE, host: "example.com", utm: {}, country: "", device: "", browser: "", os: "", props: "{}", type: "pageview", name: "page_view" };
  const rows: Array<[ts: string, visitor: string, path: string, referrer: string]> = [
    ["2026-12-03T10:00:00Z", "c1", "/pricing", "google.com"],
    ["2026-12-03T10:05:00Z", "c1", "/thanks", "checkout.dodopayments.com"],
    ["2026-12-03T11:00:00Z", "c2", "/thanks", "checkout.stripe.com"],
    ["2026-12-03T11:01:00Z", "c2", "/", ""],
    ["2026-12-03T12:00:00Z", "c3", "/thanks", "www.paypal.com"],
    ["2026-12-03T13:00:00Z", "c4", "/thanks", "test.checkout.dodopayments.com"],
    ["2026-12-03T14:00:00Z", "c5", "/", "someone.gumroad.com"],
    ["2026-12-03T15:00:00Z", "c6", "/thanks", "gumroad.com"],
    ["2026-12-03T16:00:00Z", "c7", "/", "stripe.com"],
    ["2026-12-03T17:00:00Z", "c8", "/thanks", "x.com"],
    ["2026-12-03T17:40:00Z", "c8", "/thanks", "buy.polar.sh"],
  ];
  return rows.map(([ts, visitor_id, path, referrer], i) => ({ ...base, event_id: `c${String(i).padStart(6, "0")}`, ts, visitor_id, path, referrer }));
}

const PAYER_SITE = "payers";

/**
 * Purchases from payment provider webhooks with and without who paid. pay-2 arrived twice at the same time,
 * first without a payer (sent before payers were kept) and again with one (the webhook resent): it has one.
 */
function payerEvents(): StoredEvent[] {
  const base = { site_id: PAYER_SITE, host: "", path: "", referrer: "", utm: {}, country: "", device: "", browser: "", os: "", user_id: "cus_1" };
  const pay = (event_id: string, ts: string, visitor_id: string, extra: Record<string, string>): StoredEvent => ({
    ...base,
    event_id,
    ts,
    visitor_id,
    type: "purchase",
    name: "purchase",
    props: JSON.stringify({ provider: "dodo", amount_cents: 7999, currency: "USD", order_id: event_id, ...extra }),
  });
  return [
    pay("pay-1", "2026-12-03T10:00:00Z", "b1", { payer_name: "Ada King", payer_email: "ada@example.com" }),
    pay("pay-2", "2026-12-03T11:00:00Z", "b2", {}),
    pay("pay-2", "2026-12-03T11:00:00Z", "b2", { payer_name: "Bo Li", payer_email: "bo@example.com" }),
    pay("pay-3", "2026-12-03T12:00:00Z", "b3", {}),
    // Paid in rupees; the resent copy says what it is worth in dollars.
    { ...pay("pay-4", "2026-12-03T13:00:00Z", "b4", {}), props: JSON.stringify({ provider: "dodo", amount_cents: 349900, currency: "INR", order_id: "pay-4" }) },
    { ...pay("pay-4", "2026-12-03T13:00:00Z", "b4", {}), props: JSON.stringify({ provider: "dodo", amount_cents: 349900, currency: "INR", order_id: "pay-4", base_amount_cents: 3788, base_currency: "USD" }) },
    // Paid in euros with no base amount: left out of the dollar totals.
    { ...pay("pay-5", "2026-12-03T14:00:00Z", "b5", {}), props: JSON.stringify({ provider: "stripe", amount_cents: 900, currency: "EUR", order_id: "pay-5" }) },
  ];
}

/**
 * Visitors who keep one id for days (Product mode), wander between a few pages, sometimes come back
 * days later and sometimes fire two events in the same millisecond, so windows and ties both matter.
 */
function funnelEvents(): StoredEvent[] {
  let seed = 7;
  const rand = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
  const paths = ["/", "/pricing", "/signup", "/docs"];
  const out: StoredEvent[] = [];
  const base = { site_id: FUNNEL_SITE, host: "example.com", referrer: "", utm: {}, country: "", device: "", browser: "", os: "", props: "{}" };
  let n = 0;
  for (let v = 0; v < 400; v++) {
    let t = Date.parse("2026-11-24T00:00:00Z") + Math.floor(rand() * 9 * 86_400_000);
    for (let i = 0, count = 1 + Math.floor(rand() * 8); i < count; i++) {
      t += Math.floor(rand() < 0.25 ? rand() * 4 * 86_400_000 : rand() * 900_000);
      if (t >= now.getTime()) break;
      const ts = new Date(t).toISOString();
      const event = rand() < 0.2;
      out.push({ ...base, event_id: `f${String(++n).padStart(6, "0")}`, ts, visitor_id: `p${v}`, type: event ? "event" : "pageview", name: event ? "signup" : "page_view", path: event ? "/signup" : paths[Math.floor(rand() * paths.length)]! });
      if (rand() < 0.1) out.push({ ...base, event_id: `f${String(++n).padStart(6, "0")}`, ts, visitor_id: `p${v}`, type: "pageview", name: "page_view", path: paths[Math.floor(rand() * paths.length)]! });
    }
  }
  return out;
}

describe.skipIf(!url)("ClickHouseStats matches MemoryStats", () => {
  const events = [...demoEvents(SITE, now), ...funnelEvents(), ...checkoutEvents(), ...payerEvents()];
  const memory = new MemoryStats(events);
  let ch: ClickHouseStats;
  /** Both stores with the same fixed exchange rates. */
  const RATES = async () => ({ date: "2026-12-10", perUsd: { USD: 1, INR: 92.78, EUR: 0.95 } });
  const memoryConverting = new MemoryStats(events, RATES);
  let converting: ClickHouseStats;

  beforeAll(async () => {
    const admin = createClient({ url, database: "default" });
    await admin.command({ query: "DROP TABLE IF EXISTS logbeam.events" });
    // The table as production has it: created, then given region and city.
    for (const file of ["001_events.sql", "007_events_place.sql"]) {
      const ddl = readFileSync(new URL(`../../../../db/clickhouse/${file}`, import.meta.url), "utf8");
      const statements = ddl.split(";").map((s) => s.replace(/^--.*$/gm, "").trim()).filter(Boolean);
      for (const stmt of statements) await admin.command({ query: stmt });
    }
    await admin.insert({
      table: "logbeam.events",
      values: events.map((e) => ({ ...e, session_id: "", user_id: e.user_id ?? "" })),
      format: "JSONEachRow",
      clickhouse_settings: { date_time_input_format: "best_effort" },
    });
    await admin.close();
    ch = ClickHouseStats.fromEnv({ ...process.env, CLICKHOUSE_URL: url, CLICKHOUSE_DATABASE: "logbeam" }, noRates);
    converting = ClickHouseStats.fromEnv({ ...process.env, CLICKHOUSE_URL: url, CLICKHOUSE_DATABASE: "logbeam" }, RATES);
  }, 120_000);

  const ranges = ["24h", "today", "yesterday", "7d", "30d", "90d"].map((range) => resolveRange({ range }, now));

  it("never reports a payment checkout as a source", async () => {
    const range = resolveRange({ range: "7d" }, now);
    const sources = await memory.breakdown(CHECKOUT_SITE, range, "source", 50);
    expect(sources.map((r) => r.key).sort()).toEqual(["", "google.com", "someone.gumroad.com", "stripe.com", "x.com"]);
    for (const d of ["source", "channel"] as const) expect(await ch.breakdown(CHECKOUT_SITE, range, d, 50), d).toEqual(await memory.breakdown(CHECKOUT_SITE, range, d, 50));
    expect(await ch.visitors(CHECKOUT_SITE, range, 50, 0)).toEqual(await memory.visitors(CHECKOUT_SITE, range, 50, 0));
    expect(await ch.sessions(CHECKOUT_SITE, range, 50, 0)).toEqual(await memory.sessions(CHECKOUT_SITE, range, 50, 0));
    const direct: Filter[] = [{ dimension: "source", value: "" }];
    expect(await ch.summary(CHECKOUT_SITE, range, direct)).toEqual(await memory.summary(CHECKOUT_SITE, range, direct));
  });

  it("keeps who paid on purchases, filled in by a resent webhook", async () => {
    const range = resolveRange({ range: "7d" }, now);
    const bought = await memory.purchases(PAYER_SITE, range, 10, 0);
    expect(bought.map((p) => [p.eventId, p.payer])).toEqual([
      ["pay-5", null],
      ["pay-4", null],
      ["pay-3", null],
      ["pay-2", { name: "Bo Li", email: "bo@example.com" }],
      ["pay-1", { name: "Ada King", email: "ada@example.com" }],
    ]);
    expect(await ch.purchases(PAYER_SITE, range, 10, 0)).toEqual(bought);
    expect(bought[1]).toMatchObject({ amountCents: 3788, currency: "USD", charged: { amountCents: 349900, currency: "INR" } });
    const summary = await memory.revenueSummary(PAYER_SITE, range);
    expect(summary).toMatchObject({ currency: "USD", grossCents: 3 * 7999 + 3788, purchases: 4, otherCurrencyEvents: 1 });
    expect(await ch.revenueSummary(PAYER_SITE, range)).toEqual(summary);
    // With exchange rates the €9 sale is counted too, at about $9.47.
    const converted = await memoryConverting.revenueSummary(PAYER_SITE, range);
    expect(converted).toMatchObject({ currency: "USD", grossCents: 3 * 7999 + 3788 + 947, purchases: 5, otherCurrencyEvents: 0, convertedEvents: 1, ratesDate: "2026-12-10" });
    expect(await converting.revenueSummary(PAYER_SITE, range)).toEqual(converted);
    for (const v of ["b1", "b2", "b3", "b4", "b5"]) {
      expect(await ch.visitorPurchases(PAYER_SITE, v, range.start, range.end, 5), v).toEqual(await memory.visitorPurchases(PAYER_SITE, v, range.start, range.end, 5));
    }
  });

  it("AI referrals by assistant and landing page", async () => {
    const range = resolveRange({ range: "90d" }, now);
    const rows = await memory.aiReferrals(SITE, range, 500);
    expect(rows.length).toBeGreaterThan(0);
    expect(await ch.aiReferrals(SITE, range, 500)).toEqual(rows);
    expect(await ch.aiReferrals(SITE, range, 3)).toEqual(rows.slice(0, 3));
  });

  it.each(ranges.map((r) => [r.preset, r] as const))("summary and engagement over %s", async (_name, range) => {
    expect(await ch.summary(SITE, range)).toEqual(await memory.summary(SITE, range));
    expect(await ch.engagement(SITE, range)).toEqual(await memory.engagement(SITE, range));
  });

  it.each(["UTC", "Asia/Kolkata", "America/Los_Angeles"])("active times in %s", async (zone) => {
    expect(await ch.activeTimes(SITE, now, zone)).toEqual(await memory.activeTimes(SITE, now, zone));
  });

  describe.each(["Asia/Kolkata", "America/Los_Angeles", "Australia/Adelaide"])("days in %s", (zone) => {
    const zoned = ["24h", "today", "yesterday", "7d", "30d"].map((range) => resolveRange({ range }, now, zone));

    it.each(zoned.map((r) => [r.preset, r] as const))("overview, sessions and conversions over %s", async (_name, range) => {
      expect(range.timeZone).toBe(zone);
      expect(await ch.summary(SITE, range)).toEqual(await memory.summary(SITE, range));
      expect(await ch.engagement(SITE, range)).toEqual(await memory.engagement(SITE, range));
      const series = await memory.series(SITE, range, now);
      expect(series.length).toBeGreaterThan(0);
      expect(await ch.series(SITE, range, now)).toEqual(series);
      for (const d of ["page", "source", "entry_page", "exit_page", "country"] as const) expect(await ch.breakdown(SITE, range, d, 30), d).toEqual(await memory.breakdown(SITE, range, d, 30));
      expect(await ch.aiReferrals(SITE, range, 50)).toEqual(await memory.aiReferrals(SITE, range, 50));
      const filters: Filter[] = [{ dimension: "source", value: "" }];
      expect(await ch.summary(SITE, range, filters)).toEqual(await memory.summary(SITE, range, filters));
      expect(await ch.sessions(SITE, range, 200, 0)).toEqual(await memory.sessions(SITE, range, 200, 0));
      const goals = [{ kind: "event" as const, match: "signup" }, { kind: "page" as const, match: "/docs/**" }];
      expect(await ch.goalConversions(SITE, range, goals)).toEqual(await memory.goalConversions(SITE, range, goals));
      expect(await ch.scrollDepth(SITE, range, 20)).toEqual(await memory.scrollDepth(SITE, range, 20));
      expect(problemsReport(await ch.problemGroups(SITE, range), 20)).toEqual(problemsReport(await memory.problemGroups(SITE, range), 20));
      expect(await ch.vitalsSummary(SITE, range)).toEqual(await memory.vitalsSummary(SITE, range));
      for (const metric of ["lcp", "cls", "inp"] as const) {
        expect(await ch.vitalsSeries(SITE, range, metric, now), metric).toEqual(await memory.vitalsSeries(SITE, range, metric, now));
        for (const d of ["page", "device", "browser", "country"] as const) expect(await ch.vitalsBreakdown(SITE, range, d, metric, 20), `${metric} ${d}`).toEqual(await memory.vitalsBreakdown(SITE, range, d, metric, 20));
      }
      expect(await ch.topPaths(SITE, range, 4, 20)).toEqual(await memory.topPaths(SITE, range, 4, 20));
      for (const anchor of ["entry", "any"] as const) {
        const first = await memory.nextSteps(SITE, range, [], anchor, 20);
        expect(await ch.nextSteps(SITE, range, [], anchor, 20), anchor).toEqual(first);
        const prefix = [first.rows[0]!.key];
        const second = await memory.nextSteps(SITE, range, prefix, anchor, 20);
        expect(await ch.nextSteps(SITE, range, prefix, anchor, 20), `${anchor} ${prefix}`).toEqual(second);
        const deeper = [...prefix, second.rows.find((r) => r.key !== "")!.key];
        expect(await ch.nextSteps(SITE, range, deeper, anchor, 20), `${anchor} ${deeper}`).toEqual(await memory.nextSteps(SITE, range, deeper, anchor, 20));
      }
      for (const goal of goals) expect(await ch.goalDetail(SITE, range, goal, 10, now), goal.match).toEqual(await memory.goalDetail(SITE, range, goal, 10, now));
      expect(await ch.funnel(SITE, range, [{ kind: "page", match: "/" }, { kind: "event", match: "signup" }])).toEqual(await memory.funnel(SITE, range, [{ kind: "page", match: "/" }, { kind: "event", match: "signup" }]));
      expect(await ch.eventNames(SITE, range, 10)).toEqual(await memory.eventNames(SITE, range, 10));
      expect(await ch.eventDetail(SITE, range, "signup", 10, 10, now)).toEqual(await memory.eventDetail(SITE, range, "signup", 10, 10, now));
      const top = (await memory.breakdown(SITE, range, "page", 1))[0]?.key ?? "/";
      expect(await ch.pageFlow(SITE, range, top, 8)).toEqual(await memory.pageFlow(SITE, range, top, 8));
      expect(await ch.pageGoals(SITE, range, top, goals)).toEqual(await memory.pageGoals(SITE, range, top, goals));
    }, 60_000);

    it("counts a different number of visitors than UTC days would", async () => {
      const range = resolveRange({ range: "30d" }, now, zone);
      const utc = await memory.summary(SITE, { ...range, timeZone: "UTC" });
      expect((await memory.summary(SITE, range)).visitors).not.toBe(utc.visitors);
    });
  });

  it("visitor list and one visitor's events", async () => {
    const range = resolveRange({ range: "7d" }, now);
    const list = await memory.visitors(SITE, range, 100, 0);
    expect(list.length).toBeGreaterThan(50);
    expect(await ch.visitors(SITE, range, 100, 0)).toEqual(list);
    expect(await ch.visitors(SITE, range, 20, 30)).toEqual(list.slice(30, 50));
    for (const goal of [{ kind: "event", match: "signup" }, { kind: "page", match: "/docs/**" }] as const) {
      const converted = await memory.visitors(SITE, range, 10_000, 0, { goal });
      expect(converted.length).toBeGreaterThan(0);
      expect(converted.length).toBeLessThan((await memory.visitors(SITE, range, 10_000, 0)).length);
      expect(await ch.visitors(SITE, range, 10_000, 0, { goal })).toEqual(converted);
    }
    for (const sort of VISITOR_SORTS) {
      const sorted = await memory.visitors(SITE, range, 60, 10, { sort });
      expect(await ch.visitors(SITE, range, 60, 10, { sort })).toEqual(sorted);
    }
    const id = list[3]!.visitorId;
    const from = new Date("2026-11-01T00:00:00Z");
    const to = new Date("2026-12-05T00:00:00Z");
    const mem = await memory.visitorEvents(SITE, id, from, to, 500);
    expect(mem.length).toBeGreaterThan(0);
    expect(await ch.visitorEvents(SITE, id, from, to, 500)).toEqual(mem);
  });

  it.each(DIMENSIONS.map((d) => [d] as const))("breakdown by %s", async (dimension) => {
    const range = resolveRange({ range: "30d" }, now);
    expect(await ch.breakdown(SITE, range, dimension, 50)).toEqual(await memory.breakdown(SITE, range, dimension, 50));
  });

  it.each(ranges.map((r) => [r.preset, r] as const))("event detail over %s", async (_name, range) => {
    const names = await memory.eventNames(SITE, resolveRange({ range: "30d" }, now), 10);
    expect(names.length).toBeGreaterThan(0);
    for (const { key } of [...names, { key: "no-such-event" }]) {
      expect(await ch.eventDetail(SITE, range, key, 20, 25, now), key).toEqual(await memory.eventDetail(SITE, range, key, 20, 25, now));
    }
  }, 60_000);

  it.each(ranges.map((r) => [r.preset, r] as const))("sessions list over %s", async (_name, range) => {
    const all = await memory.sessions(SITE, range, 500, 0);
    expect(all.length).toBeGreaterThan(0);
    expect(await ch.sessions(SITE, range, 500, 0)).toEqual(all);
    expect(await ch.sessions(SITE, range, 20, 10)).toEqual(all.slice(10, 30));
    const visitor = all[0]!.visitorId;
    expect(await ch.sessions(SITE, range, 50, 0, visitor)).toEqual(await memory.sessions(SITE, range, 50, 0, visitor));
  });

  it("filtered summary, engagement, series and every breakdown", async () => {
    const range = resolveRange({ range: "30d" }, now);
    const top = async (d: (typeof DIMENSIONS)[number], i = 0) => (await memory.breakdown(SITE, range, d, 10))[i]!.key;
    const sets: Filter[][] = [
      [{ dimension: "source", value: await top("source", 1) }],
      [{ dimension: "source", value: "" }],
      [{ dimension: "page", value: await top("page", 1) }],
      [{ dimension: "entry_page", value: await top("entry_page") }],
      [{ dimension: "exit_page", value: await top("exit_page") }],
      [{ dimension: "country", value: await top("country") }, { dimension: "device", value: await top("device") }],
      [{ dimension: "utm_source", value: await top("utm_source") }, { dimension: "page", value: await top("page") }],
      [{ dimension: "browser", value: "No such browser" }],
      [{ dimension: "source", op: "is_not", value: await top("source") }],
      [{ dimension: "source", op: "is_not", value: "" }],
      [{ dimension: "page", op: "is_not", value: await top("page") }],
      [{ dimension: "page", op: "contains", value: (await top("page", 1)).slice(1, 4).toUpperCase() }],
      [{ dimension: "entry_page", op: "not_contains", value: "doc" }, { dimension: "exit_page", op: "contains", value: "/" }],
      [{ dimension: "country", op: "is_not", value: await top("country") }, { dimension: "page", op: "not_contains", value: "pricing" }],
      [{ dimension: "source", op: "contains", value: "GOOGLE" }],
      [{ dimension: "channel", value: await top("channel") }],
      [{ dimension: "region", value: await top("region") }],
      [{ dimension: "city", value: await top("city") }, { dimension: "device", value: await top("device") }],
      [{ dimension: "city", op: "is_not", value: await top("city") }, { dimension: "region", op: "contains", value: "CALI" }],
      [{ dimension: "region", value: "" }],
      [{ dimension: "channel", op: "is_not", value: await top("channel", 1) }, { dimension: "page", value: await top("page") }],
      // Custom properties, read from custom events (the demo's signup plan and CTA location).
      [{ dimension: "prop", property: "plan", op: "is", value: "pro" }],
      [{ dimension: "prop", property: "location", op: "is_not", value: "hero" }],
      [{ dimension: "prop", property: "plan", op: "contains", value: "TE" }, { dimension: "country", op: "is_not", value: await top("country") }],
      [{ dimension: "prop", property: "method", op: "not_contains", value: "mail" }, { dimension: "page", op: "contains", value: "sign" }],
      // New or returning, alone and with other filters (the demo has visitors who come back, see returningVisitor in demo.ts).
      [{ dimension: "visitor", value: "returning" }],
      [{ dimension: "visitor", op: "is_not", value: "returning" }],
      [{ dimension: "visitor", value: "new" }, { dimension: "page", value: await top("page") }],
      [{ dimension: "visitor", value: "returning" }, { dimension: "source", value: "" }, { dimension: "prop", property: "plan", op: "is_not", value: "pro" }],
    ];
    for (const filters of sets) {
      const label = JSON.stringify(filters);
      const expected = await memory.summary(SITE, range, filters);
      if (filters[0]!.value !== "No such browser") expect(expected.pageviews, label).toBeGreaterThan(0);
      expect(await ch.summary(SITE, range, filters), label).toEqual(expected);
      expect(await ch.engagement(SITE, range, filters), label).toEqual(await memory.engagement(SITE, range, filters));
      expect(await ch.series(SITE, range, now, filters), label).toEqual(await memory.series(SITE, range, now, filters));
      for (const d of DIMENSIONS) expect(await ch.breakdown(SITE, range, d, 50, filters), `${label} ${d}`).toEqual(await memory.breakdown(SITE, range, d, 50, filters));
    }
   }, 120_000);

  it.each(ranges.map((r) => [r.preset, r] as const))("new and returning visits over %s", async (_name, range) => {
    const split = await memory.returningSplit(SITE, range);
    expect(await ch.returningSplit(SITE, range)).toEqual(split);
    expect(split.new + split.returning + split.unknown).toBe((await memory.summary(SITE, range)).visitors);
    const filters: Filter[] = [{ dimension: "device", value: "desktop" }];
    expect(await ch.returningSplit(SITE, range, filters)).toEqual(await memory.returningSplit(SITE, range, filters));
  });

  it("has returning visitors to compare", async () => {
    const split = await memory.returningSplit(SITE, resolveRange({ range: "30d" }, now));
    expect(split.returning).toBeGreaterThan(0);
    expect(split.new).toBeGreaterThan(0);
  });

  it.each(["UTC", "America/Los_Angeles", "Asia/Kolkata"])("weekly retention in %s", async (zone) => {
    for (const weeks of [1, 4, 12]) {
      const cohorts = await memory.weeklyRetention(SITE, weeks, now, zone);
      expect(await ch.weeklyRetention(SITE, weeks, now, zone), `${weeks} weeks`).toEqual(cohorts);
    }
    expect((await memory.weeklyRetention(SITE, 12, now, zone)).some((c) => c.returned.some((r) => r > 0))).toBe(true);
  });

  it.each(ranges.map((r) => [r.preset, r] as const))("revenue over %s", async (_name, range) => {
    const summary = await memory.revenueSummary(SITE, range);
    expect(await ch.revenueSummary(SITE, range)).toEqual(summary);
    expect(await ch.purchases(SITE, range, 25, 0)).toEqual(await memory.purchases(SITE, range, 25, 0));
    expect(await ch.purchases(SITE, range, 10, 5)).toEqual(await memory.purchases(SITE, range, 10, 5));
    for (const buyer of [...new Set((await memory.purchases(SITE, range, 25, 0)).map((p) => p.visitorId))].slice(0, 5)) {
      const mine = await memory.visitorPurchases(SITE, buyer, range.start, range.end, 10);
      expect(mine.length).toBeGreaterThan(0);
      expect(await ch.visitorPurchases(SITE, buyer, range.start, range.end, 10)).toEqual(mine);
    }
    for (const by of ATTRIBUTION_BYS) {
      const rows = await memory.attribution(SITE, range, by, summary.currency, 50);
      expect(await ch.attribution(SITE, range, by, summary.currency, 50)).toEqual(rows);
      for (const key of new Set(["", "no such row", ...rows.slice(0, 5).map((r) => r.key)])) {
        const detail = await memory.attributionDetail(SITE, range, by, key, summary.currency, 5);
        expect(await ch.attributionDetail(SITE, range, by, key, summary.currency, 5), `${by} ${key}`).toEqual(detail);
        // The drill-down's total is the row it was opened from.
        const row = rows.find((r) => r.key === key);
        if (row) expect(detail.total, `${by} ${key}`).toEqual(row);
      }
    }
  });

  it.each([1, 2, 3, 7, 30])("funnels with a %i day window", async (windowDays) => {
    const sets = [
      [
        { kind: "page" as const, match: "/" },
        { kind: "page" as const, match: "/pricing" },
        { kind: "event" as const, match: "signup" },
      ],
      [
        { kind: "page" as const, match: "/pricing" },
        { kind: "page" as const, match: "/signup" },
      ],
      [
        { kind: "page" as const, match: "/docs" },
        { kind: "page" as const, match: "/" },
        { kind: "page" as const, match: "/docs" },
        { kind: "event" as const, match: "signup" },
      ],
    ];
    for (const site of [SITE, FUNNEL_SITE]) {
      for (const range of [resolveRange({ range: "7d" }, now), resolveRange({ range: "30d" }, now)]) {
        for (const steps of sets) {
          const mem = await memory.funnel(site, range, steps, windowDays);
          if (site === FUNNEL_SITE) expect(mem.reached[0]).toBeGreaterThan(0);
          expect(await ch.funnel(site, range, steps, windowDays)).toEqual(mem);
        }
      }
    }
  });

  it("has funnel data where the window changes the answer", async () => {
    const range = resolveRange({ range: "30d" }, now);
    const steps = [
      { kind: "page" as const, match: "/pricing" },
      { kind: "event" as const, match: "signup" },
    ];
    const day = await memory.funnel(FUNNEL_SITE, range, steps, 1);
    const week = await memory.funnel(FUNNEL_SITE, range, steps, 7);
    expect(week.reached[1]).toBeGreaterThan(day.reached[1]!);
    expect(week.avgCompletionMs).toBeGreaterThan(day.avgCompletionMs!);
  });

  it("has revenue to compare, with a refund and a second currency", async () => {
    const summary = await memory.revenueSummary(SITE, resolveRange({ range: "90d" }, now));
    expect(summary.currency).toBe("USD");
    expect(summary.netCents).toBeGreaterThan(0);
    expect(summary.refunds).toBeGreaterThan(0);
    expect(summary.otherCurrencyEvents).toBeGreaterThan(0);
  });

  it("page report: flow, time on page, scroll, goals and purchases", async () => {
    const goals = [{ kind: "event" as const, match: "signup" }, { kind: "page" as const, match: "/docs/**" }, { kind: "page" as const, match: "/pricing" }];
    let timed = 0;
    let bought = 0;
    for (const range of ranges) {
      const pages = (await memory.breakdown(SITE, range, "page", 4)).map((r) => r.key);
      for (const path of [...pages, "/not-a-page"]) {
        const flow = await memory.pageFlow(SITE, range, path, 8);
        timed += flow.timeOnPage.timed;
        expect(await ch.pageFlow(SITE, range, path, 8), `${range.preset} ${path}`).toEqual(flow);
        expect(await ch.pageScroll(SITE, range, path), `${range.preset} ${path}`).toEqual(await memory.pageScroll(SITE, range, path));
        expect(await ch.pageGoals(SITE, range, path, goals), `${range.preset} ${path}`).toEqual(await memory.pageGoals(SITE, range, path, goals));
        for (const currency of ["USD", "EUR"]) {
          const purchases = await memory.pagePurchases(SITE, range, path, currency);
          bought += purchases.purchases;
          expect(await ch.pagePurchases(SITE, range, path, currency), `${range.preset} ${path} ${currency}`).toEqual(purchases);
        }
      }
    }
    // The demo data must exercise the parts that could disagree.
    expect(timed).toBeGreaterThan(0);
    expect(bought).toBeGreaterThan(0);
    const flow = await memory.pageFlow(FUNNEL_SITE, ranges[5]!, "/pricing", 8);
    expect(flow.total).toBeGreaterThan(flow.entries);
    expect(await ch.pageFlow(FUNNEL_SITE, ranges[5]!, "/pricing", 8)).toEqual(flow);
  }, 120_000);

  it("events of several visitors", async () => {
    const range = resolveRange({ range: "7d" }, now);
    const ids = (await memory.visitors(SITE, range, 8, 0)).map((v) => v.visitorId);
    const from = new Date("2026-11-01T00:00:00Z");
    const to = new Date("2026-12-05T00:00:00Z");
    const mem = await memory.eventsOfVisitors(SITE, ids, from, to, 1000);
    expect(mem.length).toBeGreaterThan(0);
    expect(await ch.eventsOfVisitors(SITE, ids, from, to, 1000)).toEqual(mem);
  });
});
