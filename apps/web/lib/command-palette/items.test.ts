import { describe, expect, it } from "vitest";
import { isPaletteShortcut, paletteItems, searchItems, siteIdFromPath, type PaletteInput } from "./items";

const sections = [
  { path: "", label: "Overview" },
  { path: "realtime", label: "Realtime" },
  { path: "revenue", label: "Revenue" },
  { path: "settings", label: "Settings" },
];
const sites = [
  { id: "s1", name: "Shop", domain: "shop.example.com" },
  { id: "s2", name: "blog.example.org", domain: "blog.example.org" },
];
const input = (over: Partial<PaletteInput> = {}): PaletteInput => ({ sites, currentSiteId: "s1", sections, canEdit: true, ...over });
const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("paletteItems", () => {
  it("leads with the current site's sections, linking under that site", () => {
    const items = paletteItems(input());
    expect(items.slice(0, 4).map((i) => [i.label, i.run])).toEqual([
      ["Overview", { kind: "go", href: "/dashboard/s1" }],
      ["Realtime", { kind: "go", href: "/dashboard/s1/realtime" }],
      ["Revenue", { kind: "go", href: "/dashboard/s1/revenue" }],
      ["Settings", { kind: "go", href: "/dashboard/s1/settings" }],
    ]);
    expect(items.find((i) => i.id === "site-import")?.run).toEqual({ kind: "go", href: "/dashboard/s1/settings/import" });
  });

  it("has no site sections off a site page", () => {
    const items = paletteItems(input({ currentSiteId: null }));
    expect(items.some((i) => i.group === "This site")).toBe(false);
    expect(items[0]!.label).toBe("All websites");
  });

  it("lists every site with its domain as a hint when the name differs, and All websites only with two or more", () => {
    const items = paletteItems(input());
    const shop = items.find((i) => i.id === "site-s1")!;
    expect(shop).toMatchObject({ label: "Shop", hint: "shop.example.com", icon: { kind: "site", domain: "shop.example.com" } });
    expect(items.find((i) => i.id === "site-s2")!.hint).toBeUndefined();
    expect(paletteItems(input({ sites: [sites[0]!] })).some((i) => i.id === "all-sites")).toBe(false);
  });

  it("offers Add a site only to people who can edit", () => {
    expect(paletteItems(input()).some((i) => i.id === "add-site")).toBe(true);
    expect(paletteItems(input({ canEdit: false })).some((i) => i.id === "add-site")).toBe(false);
  });

  it("gives every item a unique id and an icon", () => {
    const items = paletteItems(input());
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.every((i) => i.icon)).toBe(true);
  });
});

describe("searchItems", () => {
  const items = paletteItems(input());

  it("keeps everything in order with no query", () => {
    expect(searchItems(items, "  ")).toEqual(items);
  });

  it("ranks a label that starts with the query first", () => {
    expect(labels(searchItems(items, "re")).slice(0, 2)).toEqual(["Realtime", "Revenue"]);
  });

  it("finds by keyword", () => {
    expect(labels(searchItems(items, "team"))).toEqual(["Members"]);
    expect(labels(searchItems(items, "claude"))).toEqual(["AI access"]);
  });

  it("finds a site by its domain", () => {
    expect(searchItems(items, "shop.example")[0]!.id).toBe("site-s1");
  });

  it("needs every word to match", () => {
    expect(labels(searchItems(items, "shop revenue"))).toEqual(["Revenue"]);
    expect(searchItems(items, "revenue zzz")).toEqual([]);
  });

  it("matches letters in order as a last resort, and ignores case and accents", () => {
    expect(labels(searchItems(items, "rltm"))).toEqual(["Realtime"]);
    expect(labels(searchItems(items, "BÍLLING"))).toEqual(["Billing"]);
  });
});

describe("siteIdFromPath", () => {
  it("reads a known site id from a dashboard path", () => {
    expect(siteIdFromPath("/dashboard/s1", ["s1"])).toBe("s1");
    expect(siteIdFromPath("/dashboard/s1/settings/import", ["s1"])).toBe("s1");
  });
  it("is null elsewhere or for an unknown id", () => {
    expect(siteIdFromPath("/dashboard", ["s1"])).toBeNull();
    expect(siteIdFromPath("/billing", ["s1"])).toBeNull();
    expect(siteIdFromPath("/dashboard/other", ["s1"])).toBeNull();
  });
});

describe("isPaletteShortcut", () => {
  const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
  it("is Cmd+K or Ctrl+K", () => {
    expect(isPaletteShortcut(key("k", { metaKey: true }))).toBe(true);
    expect(isPaletteShortcut(key("K", { ctrlKey: true }))).toBe(true);
  });
  it("is not K alone or with other modifiers", () => {
    expect(isPaletteShortcut(key("k"))).toBe(false);
    expect(isPaletteShortcut(key("k", { metaKey: true, shiftKey: true }))).toBe(false);
    expect(isPaletteShortcut(key("j", { metaKey: true }))).toBe(false);
  });
});
