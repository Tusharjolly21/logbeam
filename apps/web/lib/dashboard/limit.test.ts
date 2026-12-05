import { describe, expect, it } from "vitest";
import { parseLimit } from "./limit";

describe("parseLimit", () => {
  it("defaults to one page for missing or invalid values", () => {
    for (const v of [undefined, "", "abc", "-5", "0", "20"]) expect(parseLimit(v)).toBe(50);
  });
  it("rounds down to whole pages and caps at 500", () => {
    expect(parseLimit("100")).toBe(100);
    expect(parseLimit("120")).toBe(100);
    expect(parseLimit("99999")).toBe(500);
  });
});
