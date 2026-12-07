import { describe, expect, it } from "vitest";
import { ACCESS_LEVELS, accessLevelOf, isAccessLevel, SCOPES, WRITE_SCOPES } from "./types";

describe("access levels", () => {
  it("maps each level's scopes back to the level, in any order", () => {
    for (const [level, scopes] of Object.entries(ACCESS_LEVELS)) {
      expect(accessLevelOf([...scopes].reverse())).toBe(level);
    }
  });

  it("knows no level for other combinations", () => {
    expect(accessLevelOf([])).toBeNull();
    expect(accessLevelOf(["analytics:write"])).toBeNull();
    expect(accessLevelOf(["analytics:read", "notes:write"])).toBeNull();
  });

  it("only accepts its own level names", () => {
    expect(isAccessLevel("notes")).toBe(true);
    expect(isAccessLevel("constructor")).toBe(false);
    expect(isAccessLevel(undefined)).toBe(false);
  });

  it("grants only known scopes, and every level that writes is marked as writing", () => {
    for (const scopes of Object.values(ACCESS_LEVELS)) for (const s of scopes) expect(SCOPES).toContain(s);
    expect(ACCESS_LEVELS.read.some((s) => WRITE_SCOPES.includes(s))).toBe(false);
    expect(ACCESS_LEVELS.notes.every((s) => WRITE_SCOPES.includes(s))).toBe(true);
  });
});
