import { describe, expect, it } from "vitest";
import { createMemoryShareLinkStore, createMemorySiteStore, createShareLinkService, createSiteService, looksLikeShareToken, newShareToken } from "./index";

async function setup() {
  const sites = createMemorySiteStore();
  const svc = createSiteService(sites);
  const made = await svc.create("w1", { domain: "example.com" }, { maxSites: 5 });
  if (!made.ok) throw new Error("setup");
  const links = createMemoryShareLinkStore();
  return { sites, svc, site: made.value, share: createShareLinkService(sites, links) };
}

describe("share link tokens", () => {
  it("are long, url-safe and different each time", () => {
    const t = newShareToken();
    expect(t).toMatch(/^lb_share_[A-Za-z0-9_-]{32}$/);
    expect(looksLikeShareToken(t)).toBe(true);
    expect(newShareToken()).not.toBe(t);
  });
  it("rejects other shapes, including a project key", () => {
    for (const bad of ["", "short", "lb_live_AAAAAAAAAAAAAAAAAAAAAAAA", `lb_share_${"a".repeat(31)}/`]) expect(looksLikeShareToken(bad)).toBe(false);
  });
});

describe("share link service", () => {
  it("is off until enabled, and enabling twice keeps the same link", async () => {
    const { share, site } = await setup();
    expect(await share.status("w1", site.id)).toEqual({ ok: true, value: null });
    const a = await share.enable("w1", site.id);
    const b = await share.enable("w1", site.id);
    if (!a.ok || !b.ok) throw new Error("enable");
    expect(b.value.token).toBe(a.value.token);
    expect((await share.resolve(a.value.token))?.id).toBe(site.id);
  });

  it("regenerating stops the old link", async () => {
    const { share, site } = await setup();
    const a = await share.enable("w1", site.id);
    const b = await share.regenerate("w1", site.id);
    if (!a.ok || !b.ok) throw new Error("enable");
    expect(b.value.token).not.toBe(a.value.token);
    expect(await share.resolve(a.value.token)).toBeNull();
    expect((await share.resolve(b.value.token))?.id).toBe(site.id);
  });

  it("disabling stops the link", async () => {
    const { share, site } = await setup();
    const a = await share.enable("w1", site.id);
    if (!a.ok) throw new Error("enable");
    expect(await share.disable("w1", site.id)).toEqual({ ok: true, value: true });
    expect(await share.resolve(a.value.token)).toBeNull();
    expect(await share.status("w1", site.id)).toEqual({ ok: true, value: null });
  });

  it("only lets the owning workspace manage the link", async () => {
    const { share, site } = await setup();
    for (const r of [await share.enable("other", site.id), await share.regenerate("other", site.id), await share.disable("other", site.id), await share.status("other", site.id)])
      expect(r).toEqual({ ok: false, error: "not_found" });
  });

  it("stops working when the site is deleted", async () => {
    const { share, svc, site } = await setup();
    const a = await share.enable("w1", site.id);
    if (!a.ok) throw new Error("enable");
    await svc.remove("w1", site.id);
    expect(await share.resolve(a.value.token)).toBeNull();
  });

  it("does not look up junk tokens", async () => {
    const { share } = await setup();
    expect(await share.resolve("nope")).toBeNull();
  });
});
