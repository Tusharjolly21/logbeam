import { describe, expect, it } from "vitest";
import { countryCode, draftToFilter, filterSuggestions, negatedOp, opsFor } from "./add-filter";
import { filterText } from "./labels";

describe("opsFor", () => {
  it("offers every operator except contains for countries, which are stored as codes", () => {
    expect(opsFor("page")).toEqual(["is", "is_not", "contains", "not_contains"]);
    expect(opsFor("country")).toEqual(["is", "is_not"]);
  });
});

describe("countryCode", () => {
  it("reads a country name or code, ignoring case", () => {
    expect(countryCode("India")).toBe("IN");
    expect(countryCode(" germany ")).toBe("DE");
    expect(countryCode("us")).toBe("US");
    expect(countryCode("UK")).toBe("GB");
    expect(countryCode("Russia")).toBe("RU");
    expect(countryCode("Atlantis")).toBeNull();
    expect(countryCode("ZZ")).toBeNull();
  });
});

describe("draftToFilter", () => {
  it("trims the text and keeps the operator", () => {
    expect(draftToFilter({ dimension: "page", op: "contains", value: "  /blog " })).toEqual({ ok: true, filter: { dimension: "page", op: "contains", value: "/blog" } });
    expect(draftToFilter({ dimension: "source", op: "is_not", value: "www.google.com" })).toEqual({ ok: true, filter: { dimension: "source", op: "is_not", value: "www.google.com" } });
  });

  it("turns a country name into its code", () => {
    expect(draftToFilter({ dimension: "country", op: "is_not", value: "India" })).toEqual({ ok: true, filter: { dimension: "country", op: "is_not", value: "IN" } });
    expect(draftToFilter({ dimension: "country", op: "is", value: "Narnia" })).toEqual({ ok: false, error: "No country called “Narnia”." });
  });

  it("explains what is missing or not allowed", () => {
    expect(draftToFilter({ dimension: "colour", op: "is", value: "red" })).toMatchObject({ ok: false });
    expect(draftToFilter({ dimension: "ai_source", op: "is", value: "x" })).toMatchObject({ ok: false });
    expect(draftToFilter({ dimension: "page", op: "matches", value: "x" })).toMatchObject({ ok: false, error: "Pick how to compare." });
    expect(draftToFilter({ dimension: "country", op: "contains", value: "in" })).toMatchObject({ ok: false, error: "Pick how to compare." });
    expect(draftToFilter({ dimension: "page", op: "contains", value: "  " })).toEqual({ ok: false, error: "Type the text to look for." });
    expect(draftToFilter({ dimension: "page", op: "is", value: "" })).toEqual({ ok: false, error: "Type or pick a value." });
    expect(draftToFilter({ dimension: "page", op: "is", value: "x".repeat(513) })).toMatchObject({ ok: false });
  });
});

describe("negatedOp", () => {
  it("flips each operator to its opposite", () => {
    expect([negatedOp(), negatedOp("is_not"), negatedOp("contains"), negatedOp("not_contains")]).toEqual(["is_not", "is", "not_contains", "contains"]);
  });
});

describe("filterSuggestions", () => {
  it("offers the non-empty rows on screen with their display text, and skips AI assistants", () => {
    const out = filterSuggestions({
      source: [{ key: "" }, { key: "www.google.com" }],
      country: [{ key: "DE" }],
      ai_source: [{ key: "chatgpt.com" }],
      device: [{ key: "" }],
    });
    expect(Object.keys(out).sort()).toEqual(["country", "source"]);
    expect(out.source).toEqual([{ value: "www.google.com", label: "www.google.com" }]);
    expect(out.country![0]).toMatchObject({ value: "DE" });
    expect(out.country![0]!.label).toContain("Germany");
  });
});

describe("filterText", () => {
  it("reads each operator, with searched text in quotes", () => {
    expect(filterText({ dimension: "source", value: "" })).toEqual({ name: "Source", op: "is", value: "Direct / none" });
    expect(filterText({ dimension: "page", op: "not_contains", value: "draft" })).toEqual({ name: "Page", op: "does not contain", value: "“draft”" });
    expect(filterText({ dimension: "country", op: "is_not", value: "IN" })).toMatchObject({ name: "Country", op: "is not" });
  });
});
