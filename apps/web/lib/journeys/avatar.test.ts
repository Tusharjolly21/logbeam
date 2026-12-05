import { describe, expect, it } from "vitest";
import { avatarSpec } from "./avatar";

describe("avatarSpec", () => {
  it("gives a label the same face every time", () => {
    expect(avatarSpec("Visitor 1845")).toEqual(avatarSpec("Visitor 1845"));
  });
  it("varies across labels", () => {
    const looks = new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify(avatarSpec(`Visitor ${i}`))));
    expect(looks.size).toBeGreaterThan(30);
  });
  it("only returns known hair styles and hex colours", () => {
    for (let i = 0; i < 40; i++) {
      const a = avatarSpec(`v${i}`);
      expect(["short", "long", "bun", "bald"]).toContain(a.hairStyle);
      for (const c of [a.bg, a.skin, a.hair, a.shirt]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
