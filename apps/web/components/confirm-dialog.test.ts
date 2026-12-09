import { describe, expect, it } from "vitest";
import { matches } from "./confirm-dialog";

describe("matches", () => {
  it("needs the exact text, ignoring spaces around it", () => {
    expect(matches("nexus-ui.com", "nexus-ui.com")).toBe(true);
    expect(matches("  nexus-ui.com ", "nexus-ui.com")).toBe(true);
    expect(matches("nexus-ui.co", "nexus-ui.com")).toBe(false);
    expect(matches("Nexus-UI.com", "nexus-ui.com")).toBe(false);
  });
  it("never matches empty text", () => {
    expect(matches("", "")).toBe(false);
    expect(matches("  ", " ")).toBe(false);
  });
});
