import { describe, expect, it } from "vitest";
import { parseVisitorSort, VISITOR_SORT_HINTS, VISITOR_SORT_LABELS, VISITOR_SORTS } from "./visitor-sort";

describe("parseVisitorSort", () => {
  it("accepts every known order", () => {
    for (const sort of VISITOR_SORTS) expect(parseVisitorSort(sort)).toBe(sort);
  });

  it("falls back to recently active for anything else", () => {
    expect(parseVisitorSort(undefined)).toBe("recent");
    expect(parseVisitorSort("")).toBe("recent");
    expect(parseVisitorSort("last_seen; DROP TABLE")).toBe("recent");
  });

  it("labels and describes every order", () => {
    expect(Object.keys(VISITOR_SORT_LABELS).sort()).toEqual([...VISITOR_SORTS].sort());
    expect(Object.keys(VISITOR_SORT_HINTS).sort()).toEqual([...VISITOR_SORTS].sort());
  });
});
