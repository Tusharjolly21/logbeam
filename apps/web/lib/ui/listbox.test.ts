import { describe, expect, it } from "vitest";
import { edgeIndex, filterOptions, matchIndex, stepIndex, type ListOption } from "./listbox";

const opts: ListOption[] = [
  { value: "", label: "Choose a goal", disabled: true },
  { value: "a", label: "Signup" },
  { value: "b", label: "Pricing" },
  { value: "c", label: "Paid", disabled: true },
  { value: "d", label: "Purchase" },
];

describe("listbox keys", () => {
  it("steps over disabled options and wraps", () => {
    expect(stepIndex(opts, 1, 1)).toBe(2);
    expect(stepIndex(opts, 2, 1)).toBe(4);
    expect(stepIndex(opts, 4, 1)).toBe(1);
    expect(stepIndex(opts, 1, -1)).toBe(4);
  });

  it("finds the edges", () => {
    expect(edgeIndex(opts, "first")).toBe(1);
    expect(edgeIndex(opts, "last")).toBe(4);
  });

  it("returns -1 when nothing can be chosen", () => {
    expect(stepIndex([{ value: "x", label: "X", disabled: true }], 0, 1)).toBe(-1);
  });

  it("jumps by typed letters and cycles on a repeated letter", () => {
    expect(matchIndex(opts, "p", 1)).toBe(2);
    expect(matchIndex(opts, "p", 2)).toBe(4);
    expect(matchIndex(opts, "pp", 4)).toBe(2);
    expect(matchIndex(opts, "pur", 1)).toBe(4);
    expect(matchIndex(opts, "zz", 1)).toBe(-1);
  });
});

describe("filterOptions", () => {
  const zones = [
    { value: "UTC", label: "UTC", hint: "Coordinated Universal Time" },
    { value: "Asia/Kolkata", label: "Kolkata", hint: "India Standard Time · UTC+5:30" },
    { value: "America/New_York", label: "New York", hint: "Eastern Standard Time · UTC−5" },
    { value: "America/Sao_Paulo", label: "São Paulo", hint: "Brasilia Standard Time · UTC−3" },
  ];
  it("matches every word in the label, hint or value, ignoring case and accents", () => {
    expect(filterOptions(zones, "kolk").map((o) => o.value)).toEqual(["Asia/Kolkata"]);
    expect(filterOptions(zones, "india time").map((o) => o.value)).toEqual(["Asia/Kolkata"]);
    expect(filterOptions(zones, "america").map((o) => o.value)).toEqual(["America/New_York", "America/Sao_Paulo"]);
    expect(filterOptions(zones, "sao").map((o) => o.value)).toEqual(["America/Sao_Paulo"]);
    expect(filterOptions(zones, "  ")).toHaveLength(4);
    expect(filterOptions(zones, "mars")).toEqual([]);
  });
});
