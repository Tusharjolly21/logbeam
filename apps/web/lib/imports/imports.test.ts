import { describe, expect, it } from "vitest";
import { ClickHouseImportRemover } from "./clickhouse";
import { MemoryImportStore } from "./memory-store";
import { createImportService } from "./service";
import { uploadToken } from "./token";
import type { SiteImport } from "./types";
import { canUndo, importedUnits, importSummary, isActive, statusOf } from "./view";

const SECRET = "s".repeat(32);
const T0 = new Date("2026-12-08T10:00:00Z");

describe("uploadToken", () => {
  it("matches importd's test vector (services/importd/internal/token)", () => {
    expect(uploadToken("test-import-secret", "imp_1", "site_1", new Date(1796745600 * 1000))).toBe(
      "v1.imp_1.site_1.1796745600.WEaoWGBqsYtY2ZJIG8UHcMAaVct_FJewtsy9StK7mxE",
    );
  });
  it("refuses ids that would break the token's dotted layout", () => {
    expect(() => uploadToken(SECRET, "imp.1", "site_1", T0)).toThrow();
    expect(() => uploadToken(SECRET, "imp_1", "", T0)).toThrow();
  });
});

function setup(now = () => T0) {
  const store = new MemoryImportStore(now);
  const removed: string[] = [];
  const service = createImportService({
    store,
    remover: { removeImport: async (site, id) => void removed.push(`${site}/${id}`) },
    secret: SECRET,
    uploadUrl: "https://import.example.com/",
    now,
    newId: (() => {
      let i = 0;
      return () => `imp_${++i}`;
    })(),
  });
  return { store, service, removed };
}

const job = (over: Partial<SiteImport>): SiteImport => ({
  id: "imp_x",
  siteId: "s1",
  source: "umami",
  status: "done",
  fileName: "events.csv",
  createdBy: null,
  createdAt: T0,
  startedAt: T0,
  finishedAt: T0,
  rowsRead: 0,
  rowsImported: 0,
  rowsSkipped: 0,
  rowsOverlap: 0,
  cutoff: null,
  firstTs: null,
  lastTs: null,
  error: null,
  ...over,
});

describe("import service", () => {
  it("creates an import awaiting its upload and hands out a one-hour upload ticket", async () => {
    const { service, store } = setup();
    const r = await service.start("s1", "posthog", "u1");
    if (!r.ok) throw new Error(r.error);
    expect(r.upload.url).toBe("https://import.example.com/v1/imports/imp_1");
    expect(r.upload.token).toBe(uploadToken(SECRET, "imp_1", "s1", new Date(T0.getTime() + 3600_000)));
    expect(await store.get("s1", "imp_1")).toMatchObject({ status: "awaiting_upload", source: "posthog", createdBy: "u1" });
  });

  it("rejects unknown sources and a second import while one is running", async () => {
    const { service, store } = setup();
    expect(await service.start("s1", "ga4", null)).toEqual({ ok: false, error: "unknown_source" });
    store.put(job({ id: "imp_run", status: "running", startedAt: new Date(T0.getTime() - 60_000) }));
    expect(await service.start("s1", "umami", null)).toEqual({ ok: false, error: "busy" });
    expect((await service.start("s2", "umami", null)).ok).toBe(true);
  });

  it("does not let a stuck import block new ones", async () => {
    const { service, store } = setup();
    store.put(job({ id: "imp_old", status: "running", startedAt: new Date(T0.getTime() - 7 * 3600_000) }));
    expect((await service.start("s1", "umami", null)).ok).toBe(true);
  });

  it("hides uploads that never started once their ticket expired", async () => {
    let now = T0;
    const { service } = setup(() => now);
    await service.start("s1", "umami", null);
    expect(await service.list("s1")).toHaveLength(1);
    now = new Date(T0.getTime() + 3600_001);
    expect(await service.list("s1")).toHaveLength(0);
  });

  it("undoes a finished import: deletes its events, then marks it removed", async () => {
    const { service, store, removed } = setup();
    store.put(job({ id: "imp_d", status: "done", rowsImported: 5 }));
    expect(await service.undo("s1", "imp_d")).toEqual({ ok: true });
    expect(removed).toEqual(["s1/imp_d"]);
    expect((await store.get("s1", "imp_d"))?.status).toBe("undone");
    expect(await service.undo("s1", "imp_d")).toEqual({ ok: false, error: "not_found" });
  });

  it("waits for a running import, but undoes a stuck one", async () => {
    const { service, store, removed } = setup();
    store.put(job({ id: "imp_r", status: "running", startedAt: new Date(T0.getTime() - 60_000) }));
    expect(await service.undo("s1", "imp_r")).toEqual({ ok: false, error: "still_running" });
    store.put(job({ id: "imp_r", status: "running", startedAt: new Date(T0.getTime() - 7 * 3600_000) }));
    expect(await service.undo("s1", "imp_r")).toEqual({ ok: true });
    expect(removed).toEqual(["s1/imp_r"]);
  });

  it("keeps an import 'removing' when the delete fails, so it can be tried again", async () => {
    const store = new MemoryImportStore(() => T0);
    let fail = true;
    const service = createImportService({
      store,
      remover: {
        removeImport: async () => {
          if (fail) throw new Error("clickhouse down");
        },
      },
      secret: SECRET,
      uploadUrl: "https://i",
      now: () => T0,
    });
    store.put(job({ id: "imp_f", status: "failed" }));
    await expect(service.undo("s1", "imp_f")).rejects.toThrow(/clickhouse/);
    expect((await store.get("s1", "imp_f"))?.status).toBe("undoing");
    fail = false;
    expect(await service.undo("s1", "imp_f")).toEqual({ ok: true });
  });

  it("only sees the site's own imports", async () => {
    const { service, store } = setup();
    store.put(job({ id: "imp_other", siteId: "s2" }));
    expect(await service.get("s1", "imp_other")).toBeNull();
    expect(await service.undo("s1", "imp_other")).toEqual({ ok: false, error: "not_found" });
  });
});

describe("ClickHouseImportRemover", () => {
  it("deletes only the import's rows, with parameters", async () => {
    const calls: unknown[] = [];
    const remover = new ClickHouseImportRemover({ command: async (c: unknown) => void calls.push(c) } as never);
    await remover.removeImport("s1", "imp_1");
    expect(calls).toEqual([
      { query: "ALTER TABLE events DELETE WHERE site_id = {site:String} AND import_id = {imp:String}", query_params: { site: "s1", imp: "imp_1" } },
      { query: "ALTER TABLE imported_daily DELETE WHERE site_id = {site:String} AND import_id = {imp:String}", query_params: { site: "s1", imp: "imp_1" } },
    ]);
  });
  it("never runs with an empty import id, which would match collected events", async () => {
    const remover = new ClickHouseImportRemover({ command: async () => {} } as never);
    await expect(remover.removeImport("s1", "")).rejects.toThrow();
  });
});

describe("import view", () => {
  it("describes a finished import in plain words", () => {
    const lines = importSummary(
      job({
        rowsImported: 12345,
        rowsOverlap: 80,
        rowsSkipped: 1,
        firstTs: new Date("2024-03-03T12:00:00Z"),
        lastTs: new Date("2026-11-30T12:00:00Z"),
        cutoff: new Date("2026-12-01T00:00:00Z"),
      }),
    );
    expect(lines).toEqual([
      "12,345 events imported, Mar 3, 2024 to Nov 30, 2026.",
      "80 events from Dec 1, 2026 on left out, because LogBeam already has that period.",
      "1 row skipped: they have no match in LogBeam, such as performance or autocapture events.",
    ]);
  });
  it("shows the error of a failed import and progress of a running one", () => {
    expect(importSummary(job({ status: "failed", error: "Bad file." }))).toEqual(["Bad file."]);
    expect(importSummary(job({ status: "failed", rowsImported: 3, error: "Stopped." }))).toEqual(["3 events imported.", "Stopped."]);
    expect(importSummary(job({ status: "running", rowsImported: 1 }))[0]).toBe("1 event imported so far.");
    expect(importSummary(job({ status: "undone", rowsImported: 2 }))).toEqual(["Its 2 events were removed."]);
  });
  it("uses the site's time zone for days", () => {
    expect(importSummary(job({ rowsImported: 1, firstTs: new Date("2026-01-01T02:00:00Z"), lastTs: new Date("2026-01-01T02:00:00Z") }), "America/New_York")[0]).toContain("Dec 31, 2025");
  });
  it("counts days for Plausible imports, shown as calendar days", () => {
    const plausible = (over: Partial<SiteImport>) => job({ source: "plausible", ...over });
    expect(importSummary(plausible({ rowsImported: 400, rowsOverlap: 3, rowsSkipped: 2, firstTs: new Date("2024-01-01T00:00:00Z"), lastTs: new Date("2025-02-03T00:00:00Z") }), "America/New_York")).toEqual([
      "400 days of totals imported, Jan 1, 2024 to Feb 3, 2025.",
      "3 days left out, because LogBeam already has data for them.",
      "2 lines of the export could not be read and were skipped.",
    ]);
    expect(importSummary(plausible({ rowsOverlap: 1 }))).toEqual(["0 days of totals imported.", "1 day left out, because LogBeam already has data for it."]);
    expect(importSummary(plausible({}))).toEqual(["The export has no days to import."]);
    expect(importSummary(plausible({ status: "undone", rowsImported: 1 }))).toEqual(["Its 1 day was removed."]);
    expect(importedUnits(plausible({ rowsImported: 30 }))).toBe("30 days");
    expect(importedUnits(job({ rowsImported: 1 }))).toBe("1 event");
  });
  it("knows when to refresh and when undo is allowed", () => {
    expect(isActive([job({ status: "done" })])).toBe(false);
    expect(isActive([job({ status: "running" })])).toBe(true);
    expect(canUndo(job({ status: "done" }), T0)).toBe(true);
    expect(canUndo(job({ status: "undone" }), T0)).toBe(false);
    expect(canUndo(job({ status: "running", startedAt: T0 }), T0)).toBe(false);
    expect(canUndo(job({ status: "running", startedAt: new Date(T0.getTime() - 7 * 3600_000) }), T0)).toBe(true);
    expect(statusOf("failed")).toEqual({ label: "Failed", tone: "critical" });
  });
});
