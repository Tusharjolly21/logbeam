import { describe, expect, it } from "vitest";
import { DEFAULT_SCRIPT_URL } from "@logbeam/sites";
import { checkScript, HEADERS_FILE, SCRIPT_FILES } from "./files";

describe("cdn files", () => {
  it("serves the script the install snippets point at", () => {
    const name = new URL(DEFAULT_SCRIPT_URL).pathname.slice(1);
    expect(SCRIPT_FILES).toContain(name);
    expect(new URL(DEFAULT_SCRIPT_URL).host).toBe("cdn.logbeam.io");
  });

  it("serves the add-ons next to it", () => {
    expect(SCRIPT_FILES).toEqual(expect.arrayContaining(["vitals.js", "scroll.js", "problems.js"]));
  });

  it("caches scripts for an hour and lets any site load them", () => {
    const [rule, ...lines] = HEADERS_FILE.trimEnd().split("\n");
    expect(rule).toBe("/*.js");
    expect(lines.every((l) => l.startsWith("  "))).toBe(true);
    expect(HEADERS_FILE).toContain("Cache-Control: public, max-age=3600, stale-while-revalidate=86400");
    expect(HEADERS_FILE).toContain("Access-Control-Allow-Origin: *");
    expect(HEADERS_FILE).toContain("X-Content-Type-Options: nosniff");
  });

  it("refuses a missing, empty or HTML script", () => {
    expect(checkScript("script.js", null)).toMatch(/missing/);
    expect(checkScript("script.js", "  \n")).toMatch(/empty/);
    expect(checkScript("script.js", "<!doctype html>")).toMatch(/HTML/);
    expect(checkScript("script.js", "!function(){}();")).toBeNull();
  });
});
