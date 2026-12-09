import { describe, expect, it } from "vitest";
import config from "../next.config";
import { NOINDEX_HEADER, NOINDEX_SOURCES } from "./marketing/crawl-rules";
import { EMBED_HEADERS, EMBED_PATH, FRAMED_NEVER, SECURITY_HEADERS } from "./security-headers";

const header = (key: string) => SECURITY_HEADERS.find((h) => h.key === key)?.value;

describe("security headers", () => {
  it("forces HTTPS for two years without preloading", () => {
    expect(header("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
  });
  it("forbids framing in both the modern and the old header", () => {
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(header("X-Frame-Options")).toBe("DENY");
  });
  it("are sent on every path, the share embed page with framing allowed", async () => {
    const rules = await config.headers!();
    expect(rules).toEqual([
      { source: FRAMED_NEVER, headers: [...SECURITY_HEADERS] },
      { source: EMBED_PATH, headers: [...EMBED_HEADERS] },
      ...NOINDEX_SOURCES.map((source) => ({ source, headers: [NOINDEX_HEADER] })),
    ]);
  });
  it("only lift framing on the embed page", () => {
    // The pattern's regex part, as Next.js matches it against the path after the leading slash.
    const re = /^(?!share\/[^/]+\/embed\/?$).*$/;
    for (const p of ["", "dashboard/x", "share/lb_share_x", "share/lb_share_x/embed/more", "recap/t"]) expect(re.test(p)).toBe(true);
    for (const p of ["share/lb_share_x/embed", "share/lb_share_x/embed/"]) expect(re.test(p)).toBe(false);
    expect(EMBED_HEADERS.find((h) => h.key === "X-Frame-Options")).toBeUndefined();
    expect(EMBED_HEADERS.find((h) => h.key === "Content-Security-Policy")?.value).toBe("frame-ancestors *; base-uri 'self'; object-src 'none'");
    expect(EMBED_HEADERS.find((h) => h.key === "Strict-Transport-Security")).toBeDefined();
  });
});
