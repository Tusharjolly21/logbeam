import { describe, expect, it } from "vitest";
import { demoNotes, withDemoNotes } from "./demo";
import { noteMarkers } from "./markers";
import { MemoryNoteStore } from "./memory-store";
import { MAX_NOTES_PER_SITE, type ChartNote } from "./types";
import { isDay, parseNoteInput } from "./validate";

describe("parseNoteInput", () => {
  it("accepts a day and text, trimming and collapsing spaces", () => {
    expect(parseNoteInput({ day: "2026-12-05", text: "  Launched   on\nProduct Hunt " })).toEqual({ ok: true, value: { day: "2026-12-05", text: "Launched on Product Hunt" } });
  });
  it.each([
    [{ day: "", text: "x" }, "Pick a day"],
    [{ day: "2026-02-30", text: "x" }, "Pick a day"],
    [{ day: "05/12/2026", text: "x" }, "Pick a day"],
    [{ day: "2026-12-05", text: "   " }, "Write what happened"],
    [{ day: "2026-12-05", text: "x".repeat(281) }, "at most 280"],
    [{ day: 5, text: 5 }, "Pick a day"],
  ])("rejects %j", (input, message) => {
    const r = parseNoteInput(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
  it("knows real days", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2027-02-29")).toBe(false);
  });
});

describe("MemoryNoteStore", () => {
  it("lists a site's notes in a day range, oldest day first", async () => {
    let n = 0;
    const store = new MemoryNoteStore(() => new Date(2026, 11, 5, 0, 0, ++n));
    await store.add("s1", { day: "2026-12-03", text: "b" });
    await store.add("s1", { day: "2026-12-01", text: "a" });
    await store.add("s1", { day: "2026-12-03", text: "c" });
    await store.add("s2", { day: "2026-12-02", text: "other site" });
    await store.add("s1", { day: "2026-11-01", text: "too early" });
    expect((await store.list("s1", "2026-12-01", "2026-12-05")).map((x) => x.text)).toEqual(["a", "b", "c"]);
  });
  it("deletes only the site's own note", async () => {
    const store = new MemoryNoteStore();
    const r = await store.add("s1", { day: "2026-12-01", text: "a" });
    if (!r.ok) throw new Error("add");
    expect(await store.delete("s2", r.note.id)).toBe(false);
    expect(await store.delete("s1", r.note.id)).toBe(true);
    expect(await store.list("s1", "2026-12-01", "2026-12-01")).toEqual([]);
  });
  it("stops at the per-site limit", async () => {
    const store = new MemoryNoteStore();
    for (let i = 0; i < MAX_NOTES_PER_SITE; i++) await store.add("s1", { day: "2026-12-01", text: `n${i}` });
    expect(await store.add("s1", { day: "2026-12-01", text: "one too many" })).toEqual({ ok: false, error: "limit" });
    expect((await store.add("s2", { day: "2026-12-01", text: "fine" })).ok).toBe(true);
  });
});

describe("demo notes", () => {
  it("seed once per site, relative to today", async () => {
    const now = new Date("2026-12-05T10:00:00Z");
    const store = withDemoNotes(new MemoryNoteStore(), () => now);
    const first = await store.list("s1", "2026-10-01", "2026-12-05");
    expect(first).toHaveLength(demoNotes(now).length);
    expect((await store.list("s1", "2026-10-01", "2026-12-05")).length).toBe(first.length);
    expect(first[0]!.day).toBe("2026-11-14");
  });
});

describe("noteMarkers", () => {
  const point = (t: string) => ({ t, visitors: 0, pageviews: 0 });
  const note = (day: string, text: string): ChartNote => ({ id: text, siteId: "s1", day, text, createdAt: new Date(0) });

  it("puts notes on their day, grouping the ones on the same day", () => {
    const series = ["2026-12-01", "2026-12-02", "2026-12-03"].map((d) => point(`${d}T00:00:00.000Z`));
    const markers = noteMarkers(series, [note("2026-12-03", "b"), note("2026-12-01", "a"), note("2026-12-03", "c")]);
    expect(markers.map((m) => [m.index, m.notes.map((n) => n.text)])).toEqual([[0, ["a"]], [2, ["b", "c"]]]);
  });
  it("sits on the first hour of the day in an hourly chart and skips days out of range", () => {
    const series = [0, 1, 2].map((h) => point(`2026-12-05T0${h}:00:00.000Z`));
    expect(noteMarkers(series, [note("2026-12-05", "a"), note("2026-12-04", "gone")]).map((m) => m.index)).toEqual([0]);
  });
  it("sits on the week or month that holds the day, and skips days past the last one", () => {
    // Weeks in India: a part week from Thu Nov 26, then Mon Nov 30 to Sun Dec 6.
    const weeks = ["2026-11-25T18:30:00.000Z", "2026-11-29T18:30:00.000Z"].map(point);
    const notes = [note("2026-11-26", "a"), note("2026-11-29", "b"), note("2026-12-02", "c"), note("2026-12-06", "d"), note("2026-12-07", "late"), note("2026-11-25", "early")];
    expect(noteMarkers(weeks, notes, "Asia/Kolkata", "week").map((m) => [m.index, m.notes.map((n) => n.text)])).toEqual([[0, ["a", "b"]], [1, ["c", "d"]]]);
    const months = ["2026-11-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z"].map(point);
    expect(noteMarkers(months, [note("2026-11-30", "a"), note("2026-12-31", "b"), note("2027-01-01", "late")], "UTC", "month").map((m) => m.index)).toEqual([0, 1]);
  });
});
