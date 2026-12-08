import { describe, expect, it } from "vitest";
import { rowMark } from "./marks";

describe("rowMark", () => {
  it("gives a site a tinted tile and no letter", () => {
    expect(rowMark("source", "https://www.google.com")).toEqual({ tone: expect.any(String) });
    expect(rowMark("source", "news.ycombinator.com")).not.toHaveProperty("letter");
  });
  it("gives the same value the same tone every time", () => {
    expect(rowMark("browser", "Chrome")?.tone).toBe(rowMark("browser", "Chrome")?.tone);
  });
  it("has no mark for pages, countries or empty values", () => {
    expect(rowMark("page", "/pricing")).toBeNull();
    expect(rowMark("country", "DE")).toBeNull();
    expect(rowMark("source", "")).toBeNull();
  });
  it("has no mark for a value that starts with a symbol", () => {
    expect(rowMark("source", "(not set)")).toBeNull();
  });
});
