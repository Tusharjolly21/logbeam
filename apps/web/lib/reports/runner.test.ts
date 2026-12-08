import { createMemoryMailer, type Mailer } from "@logbeam/mailer";
import { describe, expect, it } from "vitest";
import { MemoryStats } from "../stats/memory";
import { MemoryReportStore, type RecipientLookup } from "./memory-store";
import { createReportRunner, previewReport } from "./runner";
import { pageview } from "./test-fixtures";

const monday9 = new Date("2026-12-07T09:00:00Z");
const subscribed = new Date("2026-11-01T00:00:00Z");

const sites: Record<string, { name: string; domain: string; timezone: string }> = {
  s1: { name: "Acme", domain: "acme.com", timezone: "UTC" },
  s2: { name: "Quiet", domain: "quiet.dev", timezone: "UTC" },
  s3: { name: "Ny", domain: "ny.com", timezone: "America/New_York" },
};
const users: Record<string, string> = { u1: "ana@acme.com", u2: "bo@acme.com" };
/** u2 was removed from s1's workspace. */
const lookup: RecipientLookup = async (userId, siteId) => {
  if (userId === "u2" && siteId === "s1") return null;
  const s = sites[siteId];
  return s && users[userId] ? { email: users[userId]!, site: { id: siteId, ...s } } : null;
};

const stats = new MemoryStats([
  pageview("2026-12-01T10:00:00Z", "a", "/", "", "s1"),
  pageview("2026-12-02T10:00:00Z", "b", "/", "", "s3"),
  pageview("2026-11-03T10:00:00Z", "c", "/", "", "s1"), // November, for the monthly report
]);

function setup(opts: { mailer?: Mailer; now?: Date } = {}) {
  let clock = opts.now ?? monday9;
  const store = new MemoryReportStore(lookup, () => subscribed);
  const mailer = opts.mailer ?? createMemoryMailer();
  const errors: string[] = [];
  const runner = createReportRunner({ store, stats, mailer, baseUrl: "https://logbeam.io", now: () => clock, onError: (_e, what) => errors.push(what) });
  return { store, mailer, runner, errors, setNow: (d: Date) => (clock = d) };
}

describe("report runner", () => {
  it("sends each due weekly report once, with a one-click unsubscribe header", async () => {
    const { store, mailer, runner } = setup();
    await store.set("u1", "s1", "weekly", true);
    expect(await runner.run()).toEqual({ due: 1, sent: 1, alreadySent: 0, noTraffic: 0, failed: 0 });
    const outbox = (mailer as ReturnType<typeof createMemoryMailer>).outbox;
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ to: "ana@acme.com", subject: "Acme: 1 visitor last week", category: "email_report" });
    expect(outbox[0]!.unsubscribeUrl).toMatch(/^https:\/\/logbeam\.io\/api\/unsubscribe\?token=[A-Za-z0-9_-]{43}$/);
    expect(outbox[0]!.idempotencyKey).toBe("email-report/weekly/s1/2026-11-30/u1");

    expect(await runner.run()).toMatchObject({ due: 1, sent: 0, alreadySent: 1 });
    expect(outbox).toHaveLength(1);
  });

  it("skips people who left the workspace and sites with no traffic, without emailing", async () => {
    const { store, mailer, runner } = setup();
    await store.set("u2", "s1", "weekly", true); // removed member
    await store.set("u1", "s2", "weekly", true); // no page views
    expect(await runner.run()).toEqual({ due: 1, sent: 0, alreadySent: 0, noTraffic: 1, failed: 0 });
    expect((mailer as ReturnType<typeof createMemoryMailer>).outbox).toHaveLength(0);
  });

  it("waits for 8 AM in the site's time zone", async () => {
    const { store, mailer, runner, setNow } = setup();
    await store.set("u1", "s3", "weekly", true);
    expect((await runner.run()).due).toBe(0); // 4 AM in New York
    setNow(new Date("2026-12-07T13:00:00Z"));
    expect((await runner.run()).sent).toBe(1);
    expect((mailer as ReturnType<typeof createMemoryMailer>).outbox[0]!.subject).toBe("Ny: 1 visitor last week");
  });

  it("sends the monthly report on the 1st, for the month before", async () => {
    const { store, mailer, runner } = setup({ now: new Date("2026-12-01T09:00:00Z") });
    await store.set("u1", "s1", "monthly", true);
    expect(await runner.run()).toMatchObject({ due: 1, sent: 1 });
    expect((mailer as ReturnType<typeof createMemoryMailer>).outbox[0]!.subject).toBe("Acme: 1 visitor last month");
  });

  it("does not send a period that closed before someone subscribed", async () => {
    const store = new MemoryReportStore(lookup, () => new Date("2026-12-07T08:30:00Z"));
    const mailer = createMemoryMailer();
    await store.set("u1", "s1", "weekly", true);
    const runner = createReportRunner({ store, stats, mailer, baseUrl: "https://logbeam.io", now: () => monday9 });
    expect((await runner.run()).due).toBe(0);
  });

  it("releases a report whose email failed, so the next run retries it", async () => {
    const failing = setup({ mailer: createMemoryMailer({ fail: "unavailable" }) });
    await failing.store.set("u1", "s1", "weekly", true);
    expect(await failing.runner.run()).toMatchObject({ sent: 0, failed: 1 });
    expect(failing.errors).toEqual(["weekly report of site s1 to user u1"]);
    expect(await failing.store.claim("u1", "s1", "weekly", new Date("2026-11-30T00:00:00Z"))).toBe(true);
  });

  it("releases every claim when the site's numbers cannot be read", async () => {
    const store = new MemoryReportStore(lookup, () => subscribed);
    await store.set("u1", "s1", "weekly", true);
    const broken = Object.assign(Object.create(stats) as MemoryStats, { summary: async () => Promise.reject(new Error("clickhouse down")) });
    const runner = createReportRunner({ store, stats: broken, mailer: createMemoryMailer(), baseUrl: "https://logbeam.io", now: () => monday9 });
    expect(await runner.run()).toMatchObject({ failed: 1 });
    expect(await store.claim("u1", "s1", "weekly", new Date("2026-11-30T00:00:00Z"))).toBe(true);
  });
});

describe("memory report store", () => {
  it("keeps a subscription's token when it is turned on again, and stops one report by token", async () => {
    const store = new MemoryReportStore(lookup);
    await store.set("u1", "s1", "weekly", true);
    const [first] = await store.listForUser("u1");
    await store.set("u1", "s1", "weekly", true);
    expect((await store.listForUser("u1"))[0]!.unsubscribeToken).toBe(first!.unsubscribeToken);
    await store.set("u1", "s1", "monthly", true);
    expect(await store.removeByToken(first!.unsubscribeToken)).toMatchObject({ frequency: "weekly" });
    expect(await store.removeByToken(first!.unsubscribeToken)).toBeNull();
    expect((await store.listForUser("u1")).map((s) => s.frequency)).toEqual(["monthly"]);
    expect(await store.removeAllForUser("u1")).toBe(1);
  });
});

describe("previewReport", () => {
  it("renders last week's email for the settings page, without an unsubscribe link", async () => {
    const email = await previewReport(stats, { id: "s1", name: "Acme", domain: "acme.com", timezone: "UTC" }, "weekly", "https://logbeam.io", monday9);
    expect(email.subject).toBe("Acme: 1 visitor last week");
    expect(email.unsubscribeUrl).toBeNull();
  });
});
