import { describe, expect, it } from "vitest";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { CODING_AGENTS } from "./agents";

describe("CODING_AGENTS", () => {
  it("has a bundled logo for every agent, so none falls back to a letter", () => {
    for (const a of CODING_AGENTS) expect(BRAND_ICON_DATA[a.mark], a.name).toBeDefined();
  });
  it("names each agent once", () => {
    expect(new Set(CODING_AGENTS.map((a) => a.name)).size).toBe(CODING_AGENTS.length);
  });
});
