import { describe, expect, it } from "vitest";
import { modeHint, originHost, originLines, originsSummary } from "./general-view";

describe("originLines", () => {
  it("keeps one trimmed origin per line and drops blank lines", () => {
    expect(originLines(" https://a.com \r\n\nhttps://b.com\n")).toEqual(["https://a.com", "https://b.com"]);
  });
});

describe("originHost", () => {
  it("shows the host, with its port", () => {
    expect(originHost("https://www.nexus-ui.com")).toBe("www.nexus-ui.com");
    expect(originHost("http://localhost:3000")).toBe("localhost:3000");
  });
  it("shows anything unparsable as typed", () => {
    expect(originHost("nexus-ui.com")).toBe("nexus-ui.com");
  });
});

describe("originsSummary", () => {
  it("names one or two websites and counts the rest", () => {
    expect(originsSummary("")).toBe("No website can send visits yet");
    expect(originsSummary("https://a.com")).toBe("Only a.com can send visits");
    expect(originsSummary("https://a.com\nhttps://www.a.com")).toBe("a.com and www.a.com can send visits");
    expect(originsSummary("https://a.com\nhttps://b.com\nhttps://c.com")).toBe("a.com and 2 more can send visits");
  });
});

describe("modeHint", () => {
  it("says what each mode does", () => {
    expect(modeHint("product")).toContain("random id");
    expect(modeHint("private")).toContain("without cookies");
  });
});
