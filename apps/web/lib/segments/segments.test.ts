import { describe, expect, it } from "vitest";
import { filtersSummary } from "../dashboard/labels";
import type { Filter } from "../stats/filters";
import { MemorySegmentStore } from "./memory-store";
import { filtersToQuery, parseSegmentInput, queryToFilters, sameFilters, withFiltersHref } from "./query";
import { MAX_SEGMENTS_PER_SITE } from "./types";

const blog: Filter[] = [
  { dimension: "page", op: "contains", value: "/blog" },
  { dimension: "country", op: "is_not", value: "IN" },
];

describe("segment filters as a query string", () => {
  it("is sorted and reads back to the same filters", () => {
    expect(filtersToQuery(blog)).toBe("fc_page=%2Fblog&fn_country=IN");
    expect(queryToFilters(filtersToQuery(blog))).toEqual(blog);
    expect(filtersToQuery([{ dimension: "source", value: "" }])).toBe("f_source=%28none%29");
  });

  it("drops what is not a filter when read back", () => {
    expect(queryToFilters("f_colour=red&range=7d&f_page=%2F")).toEqual([{ dimension: "page", op: "is", value: "/" }]);
  });

  it("compares filters in any order, with is as the default operator", () => {
    expect(sameFilters(blog, [...blog].reverse())).toBe(true);
    expect(sameFilters([{ dimension: "page", value: "/" }], [{ dimension: "page", op: "is", value: "/" }])).toBe(true);
    expect(sameFilters(blog, blog.slice(0, 1))).toBe(false);
    expect(sameFilters([], [])).toBe(true);
  });

  it("links to the report with exactly the segment's filters, keeping the range and tabs", () => {
    expect(withFiltersHref("/dashboard/s1", { range: "30d", f_source: "x.com", fc_page: "docs", sources: "utm_source" }, blog)).toBe(
      "/dashboard/s1?fc_page=%2Fblog&fn_country=IN&range=30d&sources=utm_source",
    );
  });

  it("summarises the filters in one line", () => {
    expect(filtersSummary(blog)).toBe("Page contains “/blog” · Country is not 🇮🇳 India");
  });
});

describe("parseSegmentInput", () => {
  it("tidies the name and reads the filters", () => {
    expect(parseSegmentInput({ name: "  Blog   readers ", filters: "fc_page=%2Fblog" })).toEqual({ ok: true, value: { name: "Blog readers", filters: [blog[0]] } });
  });

  it("needs a name of at most 60 characters and at least one filter", () => {
    expect(parseSegmentInput({ name: " ", filters: "f_page=%2F" })).toEqual({ ok: false, error: "Give the segment a name." });
    expect(parseSegmentInput({ name: "x".repeat(61), filters: "f_page=%2F" })).toMatchObject({ ok: false });
    expect(parseSegmentInput({ name: "All", filters: "" })).toEqual({ ok: false, error: "Add a filter first, then save it as a segment." });
    expect(parseSegmentInput({ name: "All", filters: null })).toMatchObject({ ok: false });
  });
});

describe("MemorySegmentStore", () => {
  let n = 0;
  const store = () => new MemorySegmentStore(() => new Date("2026-12-08T10:00:00Z"), () => `seg-${++n}`);

  it("lists a site's segments by name, ignoring case", async () => {
    const s = store();
    await s.add("s1", { name: "zebra", filters: blog });
    await s.add("s1", { name: "Apple", filters: blog });
    await s.add("s2", { name: "other site", filters: blog });
    expect((await s.list("s1")).map((x) => x.name)).toEqual(["Apple", "zebra"]);
  });

  it("refuses a name the site already has, in any case", async () => {
    const s = store();
    expect((await s.add("s1", { name: "Blog", filters: blog })).ok).toBe(true);
    expect(await s.add("s1", { name: "BLOG", filters: blog })).toEqual({ ok: false, error: "name_taken" });
    expect((await s.add("s2", { name: "Blog", filters: blog })).ok).toBe(true);
  });

  it("stops at the per-site limit", async () => {
    const s = store();
    for (let i = 0; i < MAX_SEGMENTS_PER_SITE; i++) expect((await s.add("s1", { name: `s${i}`, filters: blog })).ok).toBe(true);
    expect(await s.add("s1", { name: "one more", filters: blog })).toEqual({ ok: false, error: "limit" });
  });

  it("deletes only a segment of the given site", async () => {
    const s = store();
    const r = await s.add("s1", { name: "Blog", filters: blog });
    if (!r.ok) throw new Error("add");
    expect(await s.delete("s2", r.segment.id)).toBe(false);
    expect(await s.delete("s1", r.segment.id)).toBe(true);
    expect(await s.list("s1")).toEqual([]);
  });

  it("hands out copies, so callers cannot change what is stored", async () => {
    const s = store();
    const r = await s.add("s1", { name: "Blog", filters: blog });
    if (!r.ok) throw new Error("add");
    r.segment.filters[0]!.value = "changed";
    expect((await s.list("s1"))[0]!.filters[0]!.value).toBe("/blog");
  });
});
