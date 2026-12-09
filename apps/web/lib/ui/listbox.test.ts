import { describe, expect, it } from "vitest";
import { edgeIndex, matchIndex, stepIndex, type ListOption } from "./listbox";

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
