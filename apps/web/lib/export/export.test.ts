import { describe, expect, it, vi } from "vitest";
import { resolveRange } from "../range";
import { toCsv } from "./csv";
import { handleExport } from "./handler";
import { exportHref } from "./link";
import { buildExport, describeFilter, exportFileName, ROW_LIMIT, type ExportStats } from "./report";
import { crc32, zip } from "./zip";

const NOW = new Date("2026-12-08T10:00:00Z");
const range = resolveRange({ range: "custom", from: "2026-11-01", to: "2026-11-30" }, NOW);

describe("toCsv", () => {
  it("quotes commas, quotes and line breaks, with CRLF line ends", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", 3], [null, 0]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",3\r\n,0\r\n');
  });
  it("defuses text that a spreadsheet would run as a formula, but not negative numbers", () => {
    expect(toCsv(["v"], [["=HYPERLINK(\"x\")"], ["+1"], ["@SUM(A1)"], ["-x"], [-5], ["/pricing"]])).toBe(
      "v\r\n\"'=HYPERLINK(\"\"x\"\")\"\r\n'+1\r\n'@SUM(A1)\r\n'-x\r\n-5\r\n/pricing\r\n",
    );
  });
});

/** Reads a stored ZIP back: enough to check the writer against the format. */
function unzip(bytes: Uint8Array): Record<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const count = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50);
    const size = v.getUint32(at + 24, true);
    const nameLen = v.getUint16(at + 28, true);
    const local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    expect(v.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + v.getUint16(local + 26, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(v.getUint32(at + 16, true));
    out[name] = dec.decode(data);
    at += 46 + nameLen;
  }
  return out;
}

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes files that read back unchanged, with UTF-8 names", () => {
    const enc = new TextEncoder();
    const files = unzip(zip([{ name: "a.csv", data: enc.encode("x\r\n") }, { name: "pagés.csv", data: enc.encode("é") }], NOW));
    expect(files).toEqual({ "a.csv": "x\r\n", "pagés.csv": "é" });
  });
});

function fakeStats(calls: string[] = []): ExportStats {
  return {
    summary: async () => ({ visitors: 10, pageviews: 25 }),
    series: async () => [
      { t: "2026-11-01T00:00:00.000Z", visitors: 4, pageviews: 9 },
      { t: "2026-11-02T00:00:00.000Z", visitors: 6, pageviews: 16 },
    ],
    breakdown: async (_s, _r, d, limit, filters) => {
      calls.push(`${d}:${limit}:${filters?.length ?? 0}`);
      if (d === "city") return [{ key: "IN|Maharashtra|Mumbai", visitors: 2, pageviews: 3 }, { key: "", visitors: 1, pageviews: 1 }];
      if (d === "region") return [{ key: "IN|Maharashtra", visitors: 2, pageviews: 3 }];
      return d === "source" ? [{ key: "", visitors: 6, pageviews: 12 }, { key: "google.com", visitors: 4, pageviews: 13 }] : [];
    },
    engagement: async () => ({ sessions: 8, bounces: 2, medianDurationSeconds: 71 }),
    eventNames: async () => [{ key: "signup", visitors: 3, events: 4 }],
  };
}

describe("buildExport", () => {
  it("writes the summary, the series and one file per breakdown", async () => {
    const calls: string[] = [];
    const files = await buildExport(fakeStats(calls), { siteId: "s1", domain: "acme.dev", range, filters: [], now: NOW });
    const byName = Object.fromEntries(files.map((f) => [f.name, new TextDecoder().decode(f.data)]));
    expect(Object.keys(byName)).toContain("custom_events.csv");
    expect(Object.keys(byName)).toHaveLength(2 + 16 + 1);
    expect(byName["summary.csv"]).toBe(
      "site,from,to,filters,visitors,pageviews,visits,bounce rate (%),visit duration (s)\r\nacme.dev,2026-11-01,2026-11-30,,10,25,8,25,71\r\n",
    );
    expect(byName["visitors.csv"]).toBe("date (UTC),visitors,pageviews\r\n2026-11-01,4,9\r\n2026-11-02,6,16\r\n");
    expect(byName["sources.csv"]).toBe("source,visitors,pageviews\r\n(none),6,12\r\ngoogle.com,4,13\r\n");
    expect(byName["custom_events.csv"]).toBe("event,visitors,events\r\nsignup,3,4\r\n");
    expect(byName["regions.csv"]).toBe('region,visitors,pageviews\r\n"Maharashtra, IN",2,3\r\n');
    expect(byName["cities.csv"]).toBe('city,visitors,pageviews\r\n"Mumbai, Maharashtra, IN",2,3\r\n(none),1,1\r\n');
    expect(calls).toContain(`page:${ROW_LIMIT}:0`);
  });

  it("names weeks by the day they start and months by year and month", async () => {
    const text = async (interval: "week" | "month") => {
      const files = await buildExport(fakeStats([]), { siteId: "s1", domain: "acme.dev", range: { ...range, interval }, filters: [], now: NOW });
      return new TextDecoder().decode(files.find((f) => f.name === "visitors.csv")!.data);
    };
    expect(await text("week")).toBe("week starting (UTC),visitors,pageviews\r\n2026-11-01,4,9\r\n2026-11-02,6,16\r\n");
    expect(await text("month")).toBe("month (UTC),visitors,pageviews\r\n2026-11,4,9\r\n2026-11,6,16\r\n");
  });

  it("applies filters everywhere and leaves out custom events, which cannot be filtered yet", async () => {
    const calls: string[] = [];
    const files = await buildExport(fakeStats(calls), { siteId: "s1", domain: "acme.dev", range, filters: [{ dimension: "country", value: "DE" }, { dimension: "source", value: "" }], now: NOW });
    expect(files.map((f) => f.name)).not.toContain("custom_events.csv");
    expect(calls.every((c) => c.endsWith(":2"))).toBe(true);
    expect(new TextDecoder().decode(files[0]!.data)).toContain("country=DE; source=(none)");
  });

  it("names the file after the site and the days it covers", () => {
    expect(exportFileName("acme.dev", range)).toBe("logbeam-acme.dev-2026-11-01-to-2026-11-30.zip");
    expect(exportFileName('evil"name', range)).toBe("logbeam-evil_name-2026-11-01-to-2026-11-30.zip");
  });
});

describe("handleExport", () => {
  const base = { siteId: "s1", stats: () => fakeStats(), range: (timeZone: string) => resolveRange({ range: "custom", from: "2026-11-01", to: "2026-11-30" }, NOW, timeZone), filters: [], now: NOW };
  it("needs a signed-in member of the site's workspace", async () => {
    expect((await handleExport({ ...base, userId: null, findSite: async () => ({ id: "s1", domain: "acme.dev", timezone: "UTC" }) })).status).toBe(401);
    expect((await handleExport({ ...base, userId: "u1", findSite: async () => null })).status).toBe(404);
  });
  it("opens the public demo to anyone, without looking up the visitor's sites", async () => {
    const findSite = vi.fn(async () => null);
    const res = await handleExport({ ...base, siteId: "demo", userId: null, findSite, publicSite: { id: "demo", domain: "example.com", timezone: "UTC" } });
    expect(res.status).toBe(200);
    expect(findSite).not.toHaveBeenCalled();
  });
  it("sends a ZIP download", async () => {
    const res = await handleExport({ ...base, userId: "u1", findSite: async () => ({ id: "s1", domain: "acme.dev", timezone: "UTC" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="logbeam-acme.dev-2026-11-01-to-2026-11-30.zip"');
    expect(Object.keys(unzip(new Uint8Array(await res.arrayBuffer())))).toContain("pages.csv");
  });
  it("counts days in the site's time zone", async () => {
    let asked: { start: Date; timeZone: string } | null = null;
    const stats = () => ({ ...fakeStats(), summary: async (_s: string, r: { start: Date; timeZone: string }) => ((asked = r), { visitors: 0, pageviews: 0 }) });
    await handleExport({ ...base, userId: "u1", findSite: async () => ({ id: "s1", domain: "acme.dev", timezone: "Asia/Kolkata" }), stats });
    expect(asked).toMatchObject({ start: new Date("2026-10-31T18:30:00Z"), timeZone: "Asia/Kolkata" });
  });
  it("answers 503 when the analytics store fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handleExport({ ...base, userId: "u1", findSite: async () => ({ id: "s1", domain: "acme.dev", timezone: "UTC" }), stats: () => ({ ...fakeStats(), summary: async () => Promise.reject(new Error("down")) }) });
    expect(res.status).toBe(503);
  });
});

describe("exportHref", () => {
  it("keeps the range and filters, and drops panel tabs and drawers", () => {
    expect(exportHref("s1", { range: "custom", from: "2026-11-01", to: "2026-11-30", f_country: "DE", sources: "utm_source", event_detail: "signup" })).toBe(
      "/api/sites/s1/export?f_country=DE&from=2026-11-01&range=custom&to=2026-11-30",
    );
    expect(exportHref("s1", { fn_country: "DE", fc_page: "blog", fnc_page: "draft" })).toBe("/api/sites/s1/export?fc_page=blog&fn_country=DE&fnc_page=draft");
  });
});

describe("describeFilter", () => {
  it("writes each operator in a short form", () => {
    expect([
      describeFilter({ dimension: "source", value: "" }),
      describeFilter({ dimension: "country", op: "is_not", value: "DE" }),
      describeFilter({ dimension: "page", op: "contains", value: "blog" }),
      describeFilter({ dimension: "page", op: "not_contains", value: "draft" }),
    ]).toEqual(["source=(none)", "country!=DE", "page~blog", "page!~draft"]);
  });
});
