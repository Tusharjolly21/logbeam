import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compileExclusions, ipv6Network, NO_EXCLUSIONS, parseExclusion, parseIp, ruleCoversIp, ruleIpBits, ruleWithin, type Exclusion, type ExclusionStore } from "./exclusions";
import { createMemoryExclusionStore } from "./memory-exclusions";
import { createPostgresExclusionStore } from "./postgres-exclusions";

const ok = (kind: string, raw: string) => {
  const r = parseExclusion(kind, raw);
  if (!r.ok) throw new Error(`${kind} ${raw}: ${r.error}`);
  return r.value;
};
const bad = (kind: unknown, raw: unknown) => parseExclusion(kind, raw).ok;

describe("parseExclusion", () => {
  it("normalizes addresses to CIDR, masking host bits", () => {
    expect(ok("ip", " 203.0.113.7 ").value).toBe("203.0.113.7");
    expect(ok("ip", "203.0.113.77/24").value).toBe("203.0.113.0/24");
    expect(ok("ip", "2001:DB8:0:0:1::1").value).toBe("2001:db8::1:0:0:1");
    expect(ok("ip", "2001:db8:abcd:1234::/48").value).toBe("2001:db8:abcd::/48");
    expect(ok("ip", "::ffff:198.51.100.4").value).toBe("198.51.100.4");
  });

  it("refuses bad addresses and catch-all ranges", () => {
    for (const v of ["", "1.2.3", "1.2.3.256", "01.2.3.4", "1.2.3.4/33", "1.2.3.4/0", "::/0", "1.2.3.4/x", "1.2.3.4/8/8", "2001:db8:::1", "g::1", "1:2:3:4:5:6:7:8:9"]) {
      expect(bad("ip", v), v).toBe(false);
    }
  });

  it("checks paths, countries and hostnames", () => {
    expect(ok("path", "/admin/**")).toEqual({ kind: "path", value: "/admin/**" });
    expect(bad("path", "admin")).toBe(false);
    expect(bad("path", "/a b")).toBe(false);
    expect(bad("path", "/a/***")).toBe(false);
    expect(bad("path", `/${"a".repeat(512)}`)).toBe(false);
    expect(ok("country", "in").value).toBe("IN");
    expect(bad("country", "IND")).toBe(false);
    expect(ok("hostname", "Staging.Example.com.").value).toBe("staging.example.com");
    expect(ok("hostname", "*.example.com").value).toBe("*.example.com");
    expect(ok("hostname", "localhost").value).toBe("localhost");
    expect(bad("hostname", "example")).toBe(false);
    expect(bad("hostname", "-x.example.com")).toBe(false);
    expect(bad("hostname", "*.*.example.com")).toBe(false);
  });

  it("refuses unknown kinds and missing values", () => {
    expect(bad("referrer", "x")).toBe(false);
    expect(bad("ip", undefined)).toBe(false);
    expect(bad("path", "   ")).toBe(false);
  });
});

describe("parseIp", () => {
  it("reads the forms a proxy header can carry", () => {
    expect(parseIp("[2001:db8::1]")).toEqual({ v: 6, n: 0x20010db8000000000000000000000001n });
    expect(parseIp("fe80::1%eth0")?.v).toBe(6);
    expect(parseIp("::ffff:10.0.0.1")).toEqual({ v: 4, n: 0x0a000001n });
    expect(parseIp("not an ip")).toBeNull();
  });
});

describe("own network helpers", () => {
  // Three privacy addresses one home handed out on three days: same /64, different second half.
  const days = ["2401:4900:8947:282a:f866:83e3:330b:3714", "2401:4900:8947:282a:69f5:25fe:6f0a:d906", "2401:4900:8947:282a:6014:25c9:7488:ada5"];
  const net = { kind: "ip", value: "2401:4900:8947:282a::/64" } as const;

  it("ipv6Network gives the /64 an address sits in, and nothing for IPv4 or junk", () => {
    for (const ip of days) expect(ipv6Network(ip)).toBe(net.value);
    expect(ipv6Network("2001:db8::1")).toBe("2001:db8::/64");
    expect(ipv6Network("203.0.113.7")).toBeNull();
    expect(ipv6Network("::ffff:203.0.113.7")).toBeNull();
    expect(ipv6Network("unknown")).toBeNull();
  });

  it("the /64 rule is valid input and matches tomorrow's address, where yesterday's exact rule does not", () => {
    expect(parseExclusion("ip", net.value)).toEqual({ ok: true, value: net });
    const yesterday = { kind: "ip", value: days[0]! } as const;
    expect(ruleCoversIp(yesterday, days[2]!)).toBe(false);
    expect(ruleCoversIp(net, days[2]!)).toBe(true);
    expect(ruleCoversIp(net, "2401:4900:8947:282b::1")).toBe(false);
    expect(compileExclusions([net]).excludesSender({ ip: days[1]!, country: "" })).toBe(true);
  });

  it("ruleCoversIp only answers for ip rules that parse", () => {
    expect(ruleCoversIp({ kind: "ip", value: "203.0.113.0/24" }, "203.0.113.9")).toBe(true);
    expect(ruleCoversIp({ kind: "country", value: "IN" }, "203.0.113.9")).toBe(false);
    expect(ruleCoversIp({ kind: "ip", value: "nope" }, "203.0.113.9")).toBe(false);
  });

  it("ruleIpBits tells one address from a range", () => {
    expect(ruleIpBits({ kind: "ip", value: days[0]! })).toEqual({ v: 6, bits: 128 });
    expect(ruleIpBits(net)).toEqual({ v: 6, bits: 64 });
    expect(ruleIpBits({ kind: "ip", value: "203.0.113.7" })).toEqual({ v: 4, bits: 32 });
    expect(ruleIpBits({ kind: "path", value: "/a" })).toBeNull();
  });

  it("ruleWithin finds the single addresses a network rule makes redundant", () => {
    for (const ip of days) expect(ruleWithin({ kind: "ip", value: ip }, net)).toBe(true);
    expect(ruleWithin(net, net)).toBe(false);
    expect(ruleWithin({ kind: "ip", value: "2001:db8::1" }, net)).toBe(false);
    expect(ruleWithin({ kind: "ip", value: "203.0.113.7" }, { kind: "ip", value: "203.0.113.0/24" })).toBe(true);
    expect(ruleWithin({ kind: "ip", value: "203.0.113.7" }, { kind: "country", value: "IN" })).toBe(false);
  });
});

describe("compileExclusions", () => {
  const rules = (...pairs: [string, string][]): Exclusion[] => pairs.map(([k, v]) => ok(k, v));

  it("is a no-op without rules", () => {
    expect(compileExclusions([])).toBe(NO_EXCLUSIONS);
    expect(NO_EXCLUSIONS.excludesSender({ ip: "1.2.3.4", country: "US" })).toBe(false);
  });

  it("matches senders by address range and country", () => {
    const m = compileExclusions(rules(["ip", "203.0.113.0/24"], ["ip", "2001:db8::/32"], ["country", "IN"]));
    expect(m.empty).toBe(false);
    expect(m.excludesSender({ ip: "203.0.113.200", country: "" })).toBe(true);
    expect(m.excludesSender({ ip: "203.0.114.1", country: "" })).toBe(false);
    expect(m.excludesSender({ ip: "::ffff:203.0.113.9", country: "" })).toBe(true);
    expect(m.excludesSender({ ip: "2001:db8:ffff::1", country: "" })).toBe(true);
    expect(m.excludesSender({ ip: "2001:db9::1", country: "" })).toBe(false);
    expect(m.excludesSender({ ip: "", country: "in" })).toBe(true);
    expect(m.excludesSender({ ip: "garbage", country: "US" })).toBe(false);
  });

  it("keeps IPv4 and IPv6 ranges apart", () => {
    // ::/96 holds the same low bits as 0.0.0.0/0-style IPv4 numbers; it must not match IPv4 senders.
    const m = compileExclusions(rules(["ip", "::/96"]));
    expect(m.excludesSender({ ip: "1.2.3.4", country: "" })).toBe(false);
    expect(m.excludesSender({ ip: "::1.2.3.4", country: "" })).toBe(true);
  });

  it("matches pages by path pattern", () => {
    const m = compileExclusions(rules(["path", "/admin/**"], ["path", "/blog/*/edit"], ["path", "/a.b"]));
    const page = (path: string) => m.excludesPage({ path, host: "example.com" });
    expect(page("/admin")).toBe(true);
    expect(page("/admin/")).toBe(true);
    expect(page("/admin/users/7")).toBe(true);
    expect(page("/administrator")).toBe(false);
    expect(page("/blog/hello/edit")).toBe(true);
    expect(page("/blog/a/b/edit")).toBe(false);
    expect(page("/a.b")).toBe(true);
    expect(page("/axb")).toBe(false);
  });

  it("supports ** inside a pattern and a bare /**", () => {
    const m = compileExclusions(rules(["path", "/docs/**/draft"]));
    expect(m.excludesPage({ path: "/docs/x/y/draft", host: "" })).toBe(true);
    expect(m.excludesPage({ path: "/docs/x/y", host: "" })).toBe(false);
    expect(compileExclusions(rules(["path", "/**"])).excludesPage({ path: "/anything/here", host: "" })).toBe(true);
  });

  it("matches hostnames exactly or by subdomain", () => {
    const m = compileExclusions(rules(["hostname", "staging.example.com"], ["hostname", "*.preview.dev"]));
    const host = (h: string) => m.excludesPage({ path: "/", host: h });
    expect(host("STAGING.example.com")).toBe(true);
    expect(host("example.com")).toBe(false);
    expect(host("pr-12.preview.dev")).toBe(true);
    expect(host("preview.dev")).toBe(false);
    expect(host("notpreview.dev")).toBe(false);
    expect(host("")).toBe(false);
  });
});

function storeTests(name: string, make: () => Promise<{ store: ExclusionStore; max: number; age?: (siteId: string, ms: number) => Promise<void> }>) {
  describe(name, () => {
    it("keeps an automatic rule for the team's network on sites that switched it on, renewing it", async () => {
      const { store } = await make();
      const net = { kind: "ip" as const, value: "2401:4900:1c38:1fc4::/64" };
      expect(await store.noteAuto(["s1", "s2"], net)).toEqual([]);
      await store.setAuto("s1", true);
      expect(await store.autoSites(["s1", "s2"])).toEqual(new Set(["s1"]));
      expect(await store.noteAuto(["s1", "s2"], net)).toEqual(["s1"]);
      expect(await store.noteAuto(["s1"], net)).toEqual(["s1"]);
      const rules = await store.list("s1");
      expect(rules).toHaveLength(1);
      expect(rules[0]).toMatchObject({ kind: "ip", value: net.value, auto: true });
      expect(rules[0]!.seenAt).toBeInstanceOf(Date);
      expect(await store.list("s2")).toEqual([]);
    });

    it("never touches a person's rule, and adding an automatic rule's value keeps it for good", async () => {
      const { store } = await make();
      await store.setAuto("s1", true);
      await store.add("s1", { kind: "ip", value: "198.51.100.4" });
      expect(await store.noteAuto(["s1"], { kind: "ip", value: "198.51.100.4" })).toEqual([]);
      expect((await store.list("s1"))[0]).toMatchObject({ auto: false, seenAt: null });
      await store.noteAuto(["s1"], { kind: "ip", value: "2001:db8:1:2::/64" });
      const kept = await store.add("s1", { kind: "ip", value: "2001:db8:1:2::/64" });
      expect(kept).toMatchObject({ ok: true, exclusion: { auto: false, seenAt: null } });
      expect(await store.list("s1")).toHaveLength(2);
    });

    it("switching off removes the automatic rules only", async () => {
      const { store } = await make();
      await store.setAuto("s1", true);
      await store.add("s1", { kind: "country", value: "US" });
      await store.noteAuto(["s1"], { kind: "ip", value: "2001:db8:1:2::/64" });
      await store.setAuto("s1", false);
      expect((await store.list("s1")).map((r) => r.value)).toEqual(["US"]);
      expect(await store.autoSites(["s1"])).toEqual(new Set());
    });

    it("lets an automatic rule lapse once nobody renews it, IPv4 sooner than IPv6", async () => {
      const { store, age } = await make();
      if (!age) return;
      await store.setAuto("s1", true);
      await store.noteAuto(["s1"], { kind: "ip", value: "2001:db8:1:2::/64" });
      await store.noteAuto(["s1"], { kind: "ip", value: "203.0.113.9" });
      await age("s1", 2 * 24 * 3600_000);
      expect((await store.list("s1")).map((r) => r.value)).toEqual(["2001:db8:1:2::/64"]);
      await age("s1", 2 * 24 * 3600_000);
      expect(await store.list("s1")).toEqual([]);
      // Coming back on the same network adds the rule afresh.
      expect(await store.noteAuto(["s1"], { kind: "ip", value: "203.0.113.9" })).toEqual(["s1"]);
      expect((await store.list("s1")).map((r) => r.value)).toEqual(["203.0.113.9"]);
    });

    it("adds, lists oldest first, and removes only its own site's rules", async () => {
      const { store } = await make();
      const a = await store.add("s1", { kind: "ip", value: "203.0.113.7" });
      const b = await store.add("s1", { kind: "path", value: "/admin/**" });
      const other = await store.add("s2", { kind: "country", value: "IN" });
      if (!a.ok || !b.ok || !other.ok) throw new Error("setup");
      expect((await store.list("s1")).map((r) => r.value)).toEqual(["203.0.113.7", "/admin/**"]);
      expect(a.exclusion).toMatchObject({ siteId: "s1", kind: "ip", value: "203.0.113.7" });
      expect(a.exclusion.createdAt).toBeInstanceOf(Date);
      expect(await store.remove("s1", other.exclusion.id)).toBe(false);
      expect(await store.remove("s1", a.exclusion.id)).toBe(true);
      expect(await store.remove("s1", a.exclusion.id)).toBe(false);
      expect((await store.list("s1")).map((r) => r.id)).toEqual([b.exclusion.id]);
      expect(await store.list("s2")).toHaveLength(1);
    });

    it("refuses duplicates and rules past the limit", async () => {
      const { store, max } = await make();
      expect(await store.add("s1", { kind: "country", value: "US" })).toMatchObject({ ok: true });
      expect(await store.add("s1", { kind: "country", value: "US" })).toEqual({ ok: false, error: "duplicate" });
      expect(await store.add("s1", { kind: "path", value: "/US" })).toMatchObject({ ok: true });
      for (let i = 2; i < max; i++) await store.add("s1", { kind: "path", value: `/p${i}` });
      expect(await store.list("s1")).toHaveLength(max);
      expect(await store.add("s1", { kind: "path", value: "/one-more" })).toEqual({ ok: false, error: "limit" });
      expect(await store.add("s1", { kind: "country", value: "US" })).toEqual({ ok: false, error: "duplicate" });
      expect(await store.add("s2", { kind: "path", value: "/one-more" })).toMatchObject({ ok: true });
    });
  });
}

storeTests("memory exclusion store", async () => {
  let t = Date.parse("2026-12-15T06:00:00Z");
  const store = createMemoryExclusionStore(4, () => new Date(t));
  return { store, max: 4, age: async (_siteId, ms) => void (t += ms) };
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres exclusion store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS exclusions_test CASCADE; CREATE SCHEMA exclusions_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=exclusions_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "029_site_exclusions.sql", "040_auto_own_visits.sql"]) await pool.query(sql(f));
  });
  afterAll(async () => {
    await pool?.end();
  });

  const reset = async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'one.com', 'one', 'k1', '{}'), ('s2', 'w1', 'two.com', 'two', 'k2', '{}')");
  };

  storeTests("on postgres", async () => {
    await reset();
    const age = async (siteId: string, ms: number) => void (await pool.query("UPDATE site_exclusions SET seen_at = seen_at - $2 * interval '1 millisecond' WHERE site_id = $1 AND auto", [siteId, ms]));
    return { store: createPostgresExclusionStore(pool, 4), max: 4, age };
  });

  it("switches on sites that already left out an address when the migration runs", async () => {
    await reset();
    await pool.query("INSERT INTO site_exclusions (id, site_id, kind, value) VALUES ('a', 's1', 'ip', '2001:db8::/64'), ('b', 's2', 'path', '/admin')");
    await pool.query(sql("040_auto_own_visits.sql"));
    expect(await createPostgresExclusionStore(pool).autoSites(["s1", "s2"])).toEqual(new Set(["s1"]));
  });

  it("drops a site's rules with the site", async () => {
    await reset();
    const store = createPostgresExclusionStore(pool);
    await store.add("s1", { kind: "hostname", value: "*.example.com" });
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.list("s1")).toEqual([]);
  });

  it("refuses a kind the code does not know", async () => {
    await reset();
    await expect(pool.query("INSERT INTO site_exclusions (id, site_id, kind, value) VALUES ('x', 's1', 'referrer', 'a')")).rejects.toThrow();
  });
});
