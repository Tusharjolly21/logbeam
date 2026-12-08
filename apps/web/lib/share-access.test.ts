import { describe, expect, it } from "vitest";
import { isUnlocked, sharePasswordError, unlockValue, visiblePanels } from "./share-access";
import { embedSnippet, embedTheme } from "./share-ui";

describe("share link unlock", () => {
  const link = { token: "lb_share_abc", passwordHash: "scrypt:1:2:3:aa:bb" };
  it("opens a link without a password for everyone", () => {
    expect(isUnlocked({ ...link, passwordHash: null }, undefined)).toBe(true);
  });
  it("opens a protected link only with its own cookie", () => {
    expect(isUnlocked(link, undefined)).toBe(false);
    expect(isUnlocked(link, "nope")).toBe(false);
    expect(isUnlocked(link, unlockValue(link.token, link.passwordHash))).toBe(true);
  });
  it("stops opening after a new password or a new link", () => {
    const cookie = unlockValue(link.token, link.passwordHash);
    expect(isUnlocked({ ...link, passwordHash: "scrypt:other" }, cookie)).toBe(false);
    expect(isUnlocked({ ...link, token: "lb_share_new" }, cookie)).toBe(false);
  });
  it("checks password length", () => {
    expect(sharePasswordError("12345")).toMatch(/at least 6/);
    expect(sharePasswordError("123456")).toBeNull();
    expect(sharePasswordError("x".repeat(201))).toMatch(/under 200/);
  });
  it("builds the embed snippet", () => {
    expect(embedSnippet("https://app.logbeam.io", "lb_share_t")).toBe('<iframe src="https://app.logbeam.io/share/lb_share_t/embed" title="Analytics by LogBeam" width="100%" height="460" style="border:0;border-radius:16px" loading="lazy"></iframe>');
    expect(embedSnippet("https://a.io", "t", "dark")).toContain("/share/t/embed?theme=dark");
  });
  it("keeps only the panels the owner left on, in page order", () => {
    const sel = [{ panel: { id: "pages" } }, { panel: { id: "sources" } }, { panel: { id: "devices" } }, { panel: { id: "countries" } }];
    expect(visiblePanels(["countries", "chart", "pages"], sel).map((s) => s.panel.id)).toEqual(["pages", "countries"]);
    expect(visiblePanels(["chart"], sel)).toEqual([]);
  });
  it("reads the embed theme", () => {
    expect(embedTheme("dark")).toBe("dark");
    expect(embedTheme("light")).toBe("light");
    expect(embedTheme("<script>")).toBe("auto");
    expect(embedTheme(undefined)).toBe("auto");
  });
});
