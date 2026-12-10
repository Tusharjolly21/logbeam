import { describe, expect, it } from "vitest";
import { dimensionUrl, pageUrl } from "./page-url";

describe("pageUrl", () => {
  it("joins the site's domain and a path", () => {
    expect(pageUrl("nexus-ui.com", "/components/button")).toBe("https://nexus-ui.com/components/button");
    expect(pageUrl("nexus-ui.com", "/")).toBe("https://nexus-ui.com/");
  });

  it("keeps a query string and adds a missing leading slash", () => {
    expect(pageUrl("nexus-ui.com", "/search?q=modal")).toBe("https://nexus-ui.com/search?q=modal");
    expect(pageUrl("nexus-ui.com", "pricing")).toBe("https://nexus-ui.com/pricing");
  });

  it("escapes spaces and other characters a path may hold", () => {
    expect(pageUrl("nexus-ui.com", "/a b")).toBe("https://nexus-ui.com/a%20b");
  });

  it("allows full URLs on the site, its www and its subdomains", () => {
    expect(pageUrl("nexus-ui.com", "https://www.nexus-ui.com/docs")).toBe("https://www.nexus-ui.com/docs");
    expect(pageUrl("nexus-ui.com", "https://docs.nexus-ui.com/x")).toBe("https://docs.nexus-ui.com/x");
  });

  it("never links off the site", () => {
    expect(pageUrl("nexus-ui.com", "//evil.com/x")).toBeNull();
    expect(pageUrl("nexus-ui.com", "https://evil.com/")).toBeNull();
    expect(pageUrl("nexus-ui.com", "https://notnexus-ui.com/")).toBeNull();
    expect(pageUrl("nexus-ui.com", "javascript:alert(1)")).toBeNull();
    expect(pageUrl("nexus-ui.com", "data:text/html,hi")).toBeNull();
  });

  it("returns null when there is nothing to open", () => {
    expect(pageUrl("nexus-ui.com", "")).toBeNull();
    expect(pageUrl("", "/pricing")).toBeNull();
    expect(pageUrl("not a host", "/pricing")).toBeNull();
  });
});

describe("dimensionUrl", () => {
  it("opens page, entry and exit rows", () => {
    expect(dimensionUrl("page", "/pricing", "nexus-ui.com")).toBe("https://nexus-ui.com/pricing");
    expect(dimensionUrl("entry_page", "/", "nexus-ui.com")).toBe("https://nexus-ui.com/");
    expect(dimensionUrl("exit_page", "", "nexus-ui.com")).toBe("https://nexus-ui.com/");
  });

  it("opens the site's own hostnames at their home page", () => {
    expect(dimensionUrl("hostname", "docs.nexus-ui.com", "nexus-ui.com")).toBe("https://docs.nexus-ui.com/");
    expect(dimensionUrl("hostname", "localhost", "nexus-ui.com")).toBeNull();
    expect(dimensionUrl("hostname", "", "nexus-ui.com")).toBeNull();
  });

  it("has no link for reports that are not pages", () => {
    expect(dimensionUrl("source", "www.google.com", "nexus-ui.com")).toBeNull();
    expect(dimensionUrl("country", "US", "nexus-ui.com")).toBeNull();
  });
});
