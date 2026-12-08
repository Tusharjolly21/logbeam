import { describe, expect, it } from "vitest";
import { createMemoryShareLinkStore, createMemorySiteStore, createShareLinkService, createSiteService, looksLikeShareToken, newShareToken, normalizeCards, SHARE_CARDS } from "./index";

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

describe("share link options", () => {
  it("start with every card, no password and no embed", async () => {
    const { share, site } = await setup();
    const a = await share.enable("w1", site.id);
    expect(a).toMatchObject({ ok: true, value: { cards: [...SHARE_CARDS], passwordHash: null, embed: false } });
  });

  it("keep known cards in page order, and refuse an empty set", async () => {
    const { share, site } = await setup();
    await share.enable("w1", site.id);
    expect(await share.configure("w1", site.id, { cards: ["events", "chart", "chart", "visitors"] })).toMatchObject({ ok: true, value: { cards: ["chart", "events"] } });
    expect(await share.configure("w1", site.id, { cards: ["visitors"] })).toEqual({ ok: false, error: "no_cards" });
    expect(normalizeCards([])).toBeNull();
  });

  it("never embed a page that has a password", async () => {
    const { share, site } = await setup();
    await share.enable("w1", site.id);
    expect(await share.configure("w1", site.id, { embed: true })).toMatchObject({ ok: true, value: { embed: true } });
    expect(await share.configure("w1", site.id, { passwordHash: "scrypt:h" })).toMatchObject({ ok: true, value: { passwordHash: "scrypt:h", embed: false } });
    expect(await share.configure("w1", site.id, { embed: true })).toMatchObject({ ok: true, value: { embed: false } });
    expect(await share.configure("w1", site.id, { passwordHash: null, embed: true })).toMatchObject({ ok: true, value: { passwordHash: null, embed: true } });
  });

  it("survive a new link, and open with the link", async () => {
    const { share, site } = await setup();
    await share.enable("w1", site.id);
    await share.configure("w1", site.id, { cards: ["chart"], passwordHash: "scrypt:h" });
    const b = await share.regenerate("w1", site.id);
    if (!b.ok) throw new Error("regenerate");
    expect(await share.open(b.value.token)).toMatchObject({ site: { id: site.id }, link: { cards: ["chart"], passwordHash: "scrypt:h" } });
  });

  it("can only be changed by the owner, on a link that exists", async () => {
    const { share, site } = await setup();
    expect(await share.configure("w1", site.id, { embed: true })).toEqual({ ok: false, error: "not_found" });
    await share.enable("w1", site.id);
    expect(await share.configure("other", site.id, { embed: true })).toEqual({ ok: false, error: "not_found" });
  });
});
