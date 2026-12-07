import { describe, expect, it } from "vitest";
import { decodeRow, drilldownDimensions, encodeRow } from "./drilldown";
import { BUYER_DIMENSIONS } from "./types";

describe("row param", () => {
  it("round-trips every key, including the empty one", () => {
    for (const key of ["", "www.google.com", "/pricing?x=1", "_already", "(none)"]) expect(decodeRow(encodeRow(key))).toBe(key);
    expect(encodeRow("")).not.toBe("");
  });

  it("ignores a missing or hand-made param", () => {
    expect(decodeRow(undefined)).toBeNull();
    expect(decodeRow("")).toBeNull();
    expect(decodeRow("www.google.com")).toBeNull();
  });
});

describe("drilldownDimensions", () => {
  it("leaves out the dimension the row is attributed by", () => {
    expect(drilldownDimensions("source", BUYER_DIMENSIONS)).toEqual(["landing", "country", "device", "browser", "os"]);
    expect(drilldownDimensions("landing", BUYER_DIMENSIONS)).toEqual(["source", "country", "device", "browser", "os"]);
    expect(drilldownDimensions("campaign", BUYER_DIMENSIONS)).toEqual(BUYER_DIMENSIONS);
  });
});
