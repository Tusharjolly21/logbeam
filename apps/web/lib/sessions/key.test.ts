import { describe, expect, it } from "vitest";
import { parseSessionKey, sessionKey } from "./key";

describe("session keys", () => {
  it("round-trips start and visitor id, including ids with ~ in them", () => {
    const key = sessionKey("2026-12-03T10:00:00.000Z", "user~42");
    expect(key).toBe("1796292000000~user~42");
    expect(parseSessionKey(key)).toEqual({ start: new Date("2026-12-03T10:00:00.000Z"), visitorId: "user~42" });
  });

  it("rejects anything else", () => {
    for (const bad of [undefined, "", "abc", "123", "~v", "12x~v", `1~${"v".repeat(257)}`]) expect(parseSessionKey(bad)).toBeNull();
  });
});
