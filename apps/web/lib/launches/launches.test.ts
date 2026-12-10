import { describe, expect, it } from "vitest";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { demoLaunches, demoProductHuntStart, demoProductHuntVisits, withDemoLaunches } from "./demo";
import { shareText, windowLabel, xShareUrl } from "./format";
import { MemoryLaunchStore } from "./memory-store";
import { recapCard } from "./share-card";
import { isPlatformHost } from "./platforms";
import { baselineRange, launchRange, liftOf, loadLaunchRoom, peakOf, phaseOf, platformVisits, recapSentence, type LaunchRoom } from "./room";
import { MAX_LAUNCHES_PER_SITE, type Launch, type NewLaunch } from "./types";
import { localDateTime, parseLaunchInput, safePostUrl } from "./validate";

const H = 3_600_000;
const T0 = new Date("2026-12-08T08:00:00Z");
const launch = (over: Partial<Launch> = {}): Launch => ({
  id: "l1",
  siteId: "s1",
  name: "Show HN",
  platform: "hackernews",
  postUrl: "",
  startsAt: T0,
  endsAt: new Date(T0.getTime() + 24 * H),
  goalId: null,
  shareToken: null,
  createdAt: T0,
  ...over,
});
const input = (over: Partial<NewLaunch> = {}): NewLaunch => ({ name: "Launch", platform: "producthunt", postUrl: "", startsAt: T0, endsAt: new Date(T0.getTime() + 24 * H), goalId: null, ...over });

let n = 0;
function view(ts: Date, visitor: string, referrer = "", path = "/"): StoredEvent {
  return {
    event_id: `e${++n}`,
    site_id: "s1",
    ts: ts.toISOString(),
    type: "pageview",
    name: "page_view",
    host: "example.com",
    path,
    referrer,
    utm: {},
    country: "US",
    device: "desktop",
    browser: "Chrome",
    os: "macOS",
    visitor_id: visitor,
    props: "{}",
  };
}

describe("localDateTime", () => {
  it("reads a wall-clock time in the site's zone", () => {
    expect(localDateTime("2026-12-08T09:00", "UTC")?.toISOString()).toBe("2026-12-08T09:00:00.000Z");
    expect(localDateTime("2026-12-08T00:01", "America/Los_Angeles")?.toISOString()).toBe("2026-12-08T08:01:00.000Z");
    expect(localDateTime("2026-07-01T12:00", "Asia/Kolkata")?.toISOString()).toBe("2026-07-01T06:30:00.000Z");
  });

  it("settles on the right side of a DST change", () => {
    // New York: clocks went back on Nov 1, so 10:00 that day is UTC-5; the day before it was UTC-4.
    expect(localDateTime("2026-11-01T10:00", "America/New_York")?.toISOString()).toBe("2026-11-01T15:00:00.000Z");
    expect(localDateTime("2026-10-31T10:00", "America/New_York")?.toISOString()).toBe("2026-10-31T14:00:00.000Z");
  });

  it("refuses garbage and dates that would roll over", () => {
    for (const bad of ["", "2026-12-08", "2026-02-30T10:00", "2026-12-08T24:00", "2026-12-08T10:60", "x2026-12-08T10:00"]) expect(localDateTime(bad, "UTC")).toBeNull();
  });
});

describe("safePostUrl", () => {
  it("keeps http(s) links and empty, refuses the rest", () => {
    expect(safePostUrl("")).toBe("");
    expect(safePostUrl("https://news.ycombinator.com/item?id=1")).toBe("https://news.ycombinator.com/item?id=1");
    expect(safePostUrl("javascript:alert(1)")).toBeNull();
    expect(safePostUrl("data:text/html,hi")).toBeNull();
    expect(safePostUrl("not a url")).toBeNull();
    expect(safePostUrl(`https://x.com/${"a".repeat(500)}`)).toBeNull();
  });
});

describe("parseLaunchInput", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  it("fills the name from the platform and starts now by default", () => {
    const r = parseLaunchInput({ platform: "producthunt", duration: "24" }, "UTC", now);
    expect(r).toEqual({ ok: true, value: { name: "Product Hunt launch", platform: "producthunt", postUrl: "", startsAt: now, endsAt: new Date(now.getTime() + 24 * H), goalId: null } });
  });

  it("reads a scheduled start in the site's zone and keeps the goal", () => {
    const r = parseLaunchInput({ platform: "hackernews", name: " Show HN: LogBeam ", duration: "48", start: "2026-12-09T09:00", goalId: "g1", postUrl: "https://news.ycombinator.com/item?id=9" }, "Europe/Berlin", now);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.name).toBe("Show HN: LogBeam");
    expect(r.value.startsAt.toISOString()).toBe("2026-12-09T08:00:00.000Z");
    expect(r.value.endsAt.getTime() - r.value.startsAt.getTime()).toBe(48 * H);
    expect(r.value.goalId).toBe("g1");
  });

  it("explains each kind of bad input", () => {
    const bad = (form: Record<string, unknown>) => {
      const r = parseLaunchInput({ platform: "x", duration: "24", ...form }, "UTC", now);
      return r.ok ? null : r.error;
    };
    expect(bad({ platform: "myspace" })).toMatch(/where you are launching/);
    expect(bad({ name: "a".repeat(81) })).toMatch(/under 80/);
    expect(bad({ postUrl: "javascript:void(0)" })).toMatch(/http/);
    expect(bad({ duration: "5" })).toMatch(/how long/);
    expect(bad({ start: "tomorrow" })).toMatch(/not a valid/);
    expect(bad({ start: "2026-10-01T09:00" })).toMatch(/30 days ago/);
    expect(bad({ start: "2027-06-01T09:00" })).toMatch(/90 days away/);
  });
});

describe("room helpers", () => {
  it("knows the phase", () => {
    const l = launch();
    expect(phaseOf(l, new Date(T0.getTime() - 1))).toBe("upcoming");
    expect(phaseOf(l, T0)).toBe("live");
    expect(phaseOf(l, l.endsAt)).toBe("ended");
  });

  it("reads from the start to now, never past the end", () => {
    const l = launch();
    expect(launchRange(l, new Date(T0.getTime() + 3 * H), "UTC")).toMatchObject({ start: T0, end: new Date(T0.getTime() + 3 * H), interval: "hour" });
    expect(launchRange(l, new Date(T0.getTime() + 99 * H), "UTC").end).toEqual(l.endsAt);
    expect(launchRange(l, new Date(T0.getTime() - H), "UTC").end).toEqual(T0);
    expect(baselineRange(l, "UTC")).toMatchObject({ start: new Date(T0.getTime() - 7 * 24 * H), end: T0 });
  });

  it("finds the busiest hour, the earliest on a tie", () => {
    const pts = [
      { t: "a", visitors: 1, pageviews: 1 },
      { t: "b", visitors: 5, pageviews: 6 },
      { t: "c", visitors: 5, pageviews: 9 },
    ];
    expect(peakOf(pts)?.t).toBe("b");
    expect(peakOf([{ t: "a", visitors: 0, pageviews: 0 }])).toBeNull();
  });

  it("counts the platform's hosts and subdomains only", () => {
    expect(isPlatformHost("x", "t.co")).toBe(true);
    expect(isPlatformHost("producthunt", "www.producthunt.com")).toBe(true);
    expect(isPlatformHost("producthunt", "notproducthunt.com")).toBe(false);
    const rows = [
      { key: "news.ycombinator.com", visitors: 30, pageviews: 40 },
      { key: "hn.algolia.com", visitors: 4, pageviews: 4 },
      { key: "", visitors: 10, pageviews: 12 },
    ];
    expect(platformVisits(launch(), rows)).toBe(30);
    expect(platformVisits(launch({ platform: "other" }), rows)).toBe(0);
  });

  it("compares the pace with the baseline once a quarter hour has passed", () => {
    expect(liftOf(120, 2 * H, 10)).toBe(6);
    expect(liftOf(120, 10 * 60_000, 10)).toBeNull();
    expect(liftOf(120, 2 * H, 0)).toBeNull();
  });
});

describe("recapSentence", () => {
  const room = (over: Partial<LaunchRoom> = {}): LaunchRoom => ({
    phase: "ended",
    elapsedMs: 24 * H,
    durationMs: 24 * H,
    visitors: 1240,
    pageviews: 2000,
    platformVisitors: 812,
    baselinePerHour: 8.3,
    lift: 6.23,
    series: [],
    peak: null,
    sources: [],
    countries: [],
    devices: [],
    landingPages: [],
    signups: { name: "Sign up", visitors: 41, conversions: 44 },
    revenue: null,
    ...over,
  });

  it("sums the launch up in plain words", () => {
    expect(recapSentence(launch(), room())).toBe("Show HN brought 1,240 visitors in 24 hours, 6.2× the usual pace. 812 came straight from Hacker News, and 41 visitors reached Sign up.");
  });

  it("leaves out what it does not know", () => {
    expect(recapSentence(launch({ platform: "other", name: "Launch" }), room({ lift: 1.1, signups: null, elapsedMs: 3 * 86_400_000 }))).toBe("Launch brought 1,240 visitors in 3 days.");
    expect(recapSentence(launch(), room({ visitors: 1, lift: 14.6, platformVisitors: 0, signups: null, elapsedMs: 20 * 60_000 }))).toBe("Show HN brought 1 visitor in 20 minutes, 15× the usual pace.");
    expect(recapSentence(launch(), room({ phase: "upcoming" }))).toBe("Show HN has not started yet.");
  });
});

describe("loadLaunchRoom", () => {
  it("counts the launch window, the platform's share and the lift over the week before", async () => {
    const events: StoredEvent[] = [];
    // One visitor a day in the week before: a baseline of 1/24 per hour.
    for (let d = 1; d <= 7; d++) events.push(view(new Date(T0.getTime() - d * 24 * H + H), `b${d}`));
    // During the first two hours: 6 from Hacker News, 2 direct.
    for (let i = 0; i < 6; i++) events.push(view(new Date(T0.getTime() + (i % 2) * H + 60_000 * i), `hn${i}`, "news.ycombinator.com", "/blog/launch"));
    events.push(view(new Date(T0.getTime() + 30 * 60_000), "d1"));
    events.push(view(new Date(T0.getTime() + 90 * 60_000), "d2"));
    events.push({ ...view(new Date(T0.getTime() + 95 * 60_000), "hn1"), type: "event", name: "signup" });
    const stats = new MemoryStats(events);
    const now = new Date(T0.getTime() + 2 * H);
    const r = await loadLaunchRoom({ stats, goal: { kind: "event", match: "signup", name: "Sign up" } }, launch(), now, "UTC");
    expect(r.phase).toBe("live");
    expect(r.visitors).toBe(8);
    expect(r.platformVisitors).toBe(6);
    expect(r.baselinePerHour).toBeCloseTo(1 / 24);
    expect(r.lift).toBeCloseTo(8 / 2 / (1 / 24));
    expect(r.series.reduce((s, p) => s + p.visitors, 0)).toBe(8);
    expect(r.peak).not.toBeNull();
    expect(r.landingPages[0]).toMatchObject({ key: "/blog/launch", visitors: 6 });
    expect(r.signups).toMatchObject({ name: "Sign up", visitors: 1 });
    expect(r.revenue).toBeNull();
  });

  it("reads nothing of the window before the start", async () => {
    const r = await loadLaunchRoom({ stats: new MemoryStats([]), goal: null }, launch(), new Date(T0.getTime() - H), "UTC");
    expect(r).toMatchObject({ phase: "upcoming", visitors: 0, lift: null, series: [], signups: null, revenue: null });
  });
});

describe("MemoryLaunchStore", () => {
  it("lists newest first per site and keeps the limit", async () => {
    let id = 0;
    const store = new MemoryLaunchStore([], () => `l${++id}`);
    await store.add("s1", input({ startsAt: T0 }));
    await store.add("s1", input({ startsAt: new Date(T0.getTime() + H), endsAt: new Date(T0.getTime() + 2 * H) }));
    await store.add("s2", input());
    expect((await store.list("s1")).map((l) => l.id)).toEqual(["l2", "l1"]);
    for (let i = 2; i < MAX_LAUNCHES_PER_SITE; i++) await store.add("s1", input());
    expect(await store.add("s1", input())).toBeNull();
  });

  it("ends early only inside the window, shares and removes within the site", async () => {
    const store = new MemoryLaunchStore([], () => "l1");
    await store.add("s1", input());
    expect((await store.end("s1", "l1", new Date(T0.getTime() + 99 * H)))?.endsAt).toEqual(new Date(T0.getTime() + 24 * H));
    expect((await store.end("s1", "l1", new Date(T0.getTime() + 5 * H)))?.endsAt).toEqual(new Date(T0.getTime() + 5 * H));
    expect(await store.end("s2", "l1", T0)).toBeNull();
    expect(await store.setShareToken("s2", "l1", "tok")).toBeNull();
    await store.setShareToken("s1", "l1", "tok");
    expect((await store.byToken("tok"))?.id).toBe("l1");
    expect(await store.byToken("nope")).toBeNull();
    await store.setShareToken("s1", "l1", null);
    expect(await store.byToken("tok")).toBeNull();
    expect(await store.remove("s2", "l1")).toBe(false);
    expect(await store.remove("s1", "l1")).toBe(true);
  });
});

describe("demo launches", () => {
  it("runs today's Product Hunt launch from the latest 08:00 UTC", () => {
    expect(demoProductHuntStart(new Date("2026-12-08T15:30:00Z")).toISOString()).toBe("2026-12-08T08:00:00.000Z");
    expect(demoProductHuntStart(new Date("2026-12-08T07:59:00Z")).toISOString()).toBe("2026-12-07T08:00:00.000Z");
  });

  it("sends visits from Product Hunt up to now, the same on every load", () => {
    const now = new Date("2026-12-08T15:30:00Z");
    const a = demoProductHuntVisits("demo", now);
    expect(a).toEqual(demoProductHuntVisits("demo", now));
    expect(a.length).toBeGreaterThan(300);
    expect(a.every((e) => e.ts >= "2026-12-08T08:00:00.000Z" && e.ts < now.toISOString())).toBe(true);
    expect(a.some((e) => e.referrer === "www.producthunt.com")).toBe(true);
    expect(a.some((e) => e.name === "signup")).toBe(true);
  });

  it("seeds each site once, with its sign-up goal", async () => {
    const now = new Date("2026-12-08T15:30:00Z");
    let goalReads = 0;
    const store = withDemoLaunches(new MemoryLaunchStore(), async () => (++goalReads, "g-signup"), () => now);
    const [a, b] = await Promise.all([store.list("s1"), store.list("s1")]);
    expect(a.map((l) => l.platform)).toEqual(["producthunt", "hackernews"]);
    expect(b).toHaveLength(2);
    expect(a.every((l) => l.goalId === "g-signup")).toBe(true);
    expect(phaseOf(a[0]!, now)).toBe("live");
    expect(phaseOf(a[1]!, now)).toBe("ended");
    expect(goalReads).toBe(1);
    expect(demoLaunches(now, null)[1]!.startsAt.toISOString()).toBe("2026-12-06T14:00:00.000Z");
  });
});

describe("recap text", () => {
  it("labels the window in the site's zone", () => {
    expect(windowLabel(launch(), "UTC")).toBe("Dec 8, 8:00 AM – Dec 9, 8:00 AM UTC");
    expect(windowLabel(launch({ endsAt: new Date(T0.getTime() + 6 * H) }), "America/Los_Angeles")).toBe("Dec 8, 12:00 AM – 6:00 AM UTC−8");
    expect(windowLabel(launch(), "Asia/Kolkata")).toBe("Dec 8, 1:30 PM – Dec 9, 1:30 PM UTC+5:30");
    expect(windowLabel(launch(), "UTC", false)).toBe("Dec 8, 8:00 AM – Dec 9, 8:00 AM");
  });
  it("tags the post and builds the X link", () => {
    expect(shareText(launch(), "Show HN brought 9 visitors.")).toBe("Show HN brought 9 visitors. #ShowHN");
    expect(shareText(launch({ platform: "x" }), "a".repeat(400))).toHaveLength(260);
    expect(xShareUrl("hi there", "https://logbeam.io/recap/t")).toBe("https://x.com/intent/post?text=hi+there&url=https%3A%2F%2Flogbeam.io%2Frecap%2Ft");
  });
});

describe("recapCard", () => {
  const series = Array.from({ length: 8 }, (_, i) => ({ t: new Date(T0.getTime() + i * H).toISOString(), visitors: [5, 40, 12, 9, 7, 6, 4, 3][i]!, pageviews: 10 }));
  const base: LaunchRoom = {
    phase: "ended",
    elapsedMs: 24 * H,
    durationMs: 24 * H,
    visitors: 1240,
    pageviews: 2100,
    platformVisitors: 812,
    baselinePerHour: 8.4,
    lift: 6.23,
    series,
    peak: null,
    sources: [
      { key: "news.ycombinator.com", visitors: 812, pageviews: 900 },
      { key: "", visitors: 203, pageviews: 300 },
      { key: "www.google.com", visitors: 101, pageviews: 150 },
      { key: "obscure-blog.example", visitors: 40, pageviews: 50 },
      { key: "t.co", visitors: 20, pageviews: 30 },
      { key: "reddit.com", visitors: 10, pageviews: 12 },
    ],
    countries: [{ key: "US", visitors: 500, pageviews: 800 }, { key: "", visitors: 90, pageviews: 100 }, { key: "de", visitors: 124, pageviews: 200 }],
    devices: [{ key: "desktop", visitors: 900, pageviews: 1500 }, { key: "", visitors: 3, pageviews: 3 }, { key: "mobile", visitors: 300, pageviews: 500 }],
    landingPages: [{ key: "/", visitors: 700, pageviews: 800 }, { key: "/pricing", visitors: 90, pageviews: 120 }, { key: "/docs", visitors: 40, pageviews: 50 }],
    signups: { name: "Sign up", visitors: 41, conversions: 44 },
    revenue: null,
  };
  const site = { domain: "acme.com", timezone: "UTC" };

  it("leads with visitors, then pace, the platform and sign-ups, each with a note", () => {
    const c = recapCard(launch(), site, base);
    expect(c.title).toBe("Show HN");
    expect(c.domain).toBe("acme.com");
    expect(c.window).toBe("Dec 8, 8:00 AM – Dec 9, 8:00 AM UTC");
    expect(c.stats).toEqual([
      { kind: "visitors", label: "Visitors", value: "1,240", note: "in 24 hours" },
      { kind: "pace", label: "Pace", value: "6.2×", note: "vs 8 an hour before" },
      { kind: "platform", label: "From Hacker News", value: "812", note: "65% of visitors" },
      { kind: "goal", label: "Signed up", value: "41", note: "3.3% of visitors" },
    ]);
  });
  it("labels every sixth hour and marks the busiest one", () => {
    const c = recapCard(launch(), site, base);
    expect(c.hours.map((h) => h.label)).toEqual(["8 AM", null, null, null, null, null, "2 PM", null]);
    expect(c.hours.map((h) => h.visitors)).toEqual([5, 40, 12, 9, 7, 6, 4, 3]);
    expect(c.peak).toEqual({ index: 1, value: "40", label: "9 AM" });
    expect(recapCard(launch(), { domain: "acme.com", timezone: "Asia/Kolkata" }, base).peak?.label).toBe("2 PM");
  });
  it("lists five sources with their logos, a globe for the rest and direct traffic by name", () => {
    const c = recapCard(launch(), site, base);
    expect(c.sources.map(({ label, brand }) => [label, brand])).toEqual([
      ["news.ycombinator.com", "hackernews"],
      ["Direct / none", null],
      ["google.com", "google"],
      ["obscure-blog.example", null],
      ["t.co", "x"],
    ]);
    expect(c.sources[0]!.share).toBe(1);
    expect(c.sources[1]!.share).toBeCloseTo(203 / 812);
  });
  it("lists countries with a code, by name, with their share of visitors", () => {
    expect(recapCard(launch(), site, base).countries).toEqual([
      { code: "US", name: "United States", visitors: 500, share: "40%" },
      { code: "DE", name: "Germany", visitors: 124, share: "10%" },
    ]);
  });
  it("fills in with pageviews, shortens a long name and has no peak without visitors", () => {
    const c = recapCard(launch({ platform: "other", name: "x".repeat(60) }), site, { ...base, visitors: 0, lift: null, signups: null, series: [], sources: [], elapsedMs: 3 * 24 * H });
    expect(c.title).toHaveLength(48);
    expect(c.stats.map((s) => s.kind)).toEqual(["visitors", "pageviews"]);
    expect(c.stats[0]!.note).toBe("in 3 days");
    expect(c.stats[1]!.note).toBe("no visits yet");
    expect(c.peak).toBeNull();
    expect(c.sources).toEqual([]);
  });
  it("names another goal and leaves out a small lift", () => {
    const c = recapCard(launch(), site, { ...base, lift: 1.2, signups: { name: "Start trial", visitors: 3, conversions: 3 } });
    expect(c.stats.map((s) => s.label)).toEqual(["Visitors", "From Hacker News", "Start trial", "Pageviews"]);
  });
});
