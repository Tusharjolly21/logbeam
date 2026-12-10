import { describe, expect, it } from "vitest";
import { overflowEdges } from "./overflow-edges";

describe("overflowEdges", () => {
  it("is none when the row fits, even with sub-pixel rounding", () => {
    expect(overflowEdges(0, 300, 300)).toBe("none");
    expect(overflowEdges(0, 300, 300.6)).toBe("none");
  });

  it("is end at the start of a row that runs past the right edge", () => {
    expect(overflowEdges(0, 300, 420)).toBe("end");
  });

  it("is both in the middle and start once scrolled to the end", () => {
    expect(overflowEdges(60, 300, 420)).toBe("both");
    expect(overflowEdges(120, 300, 420)).toBe("start");
    expect(overflowEdges(119.5, 300, 420)).toBe("start");
  });
});
