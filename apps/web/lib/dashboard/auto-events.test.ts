import { describe, expect, it } from "vitest";
import { eventLabel, isAutoEvent } from "./auto-events";

describe("auto events", () => {
  it("names the events the script records on its own, and leaves others as sent", () => {
    expect(eventLabel("outbound_click")).toBe("Outbound link clicks");
    expect(eventLabel("file_download")).toBe("File downloads");
    expect(eventLabel("signup")).toBe("signup");
    expect(eventLabel("")).toBeNull();
    expect(isAutoEvent("toString")).toBe(false);
    expect(isAutoEvent("__proto__")).toBe(false);
  });
});
