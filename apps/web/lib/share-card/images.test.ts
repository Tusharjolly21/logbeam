import { describe, expect, it, vi } from "vitest";
import type { CardShot, ShotRow } from "./model";
import { resolveImages, type ImageSources } from "./images";

const row = (key: string, mark: ShotRow["mark"]): ShotRow => ({ key, label: key, share: "10%", bar: 1, value: null, mark });
const shot = (domain: string, rows: ShotRow[]): CardShot => ({ site: { name: domain, domain }, range: "Last 7 days", section: { title: "Sources", tab: null, icon: "link" }, headline: "", sub: "", rows, hero: { kind: "logos" } });

function sources(over: Partial<ImageSources> = {}): ImageSources {
  return { logos: vi.fn(async (f: string) => `<svg id="${f}"/>`), favicon: vi.fn(async () => ({ bytes: new Uint8Array([1, 2]).buffer, contentType: "image/png" })), dark: true, ...over };
}

describe("resolveImages", () => {
  it("reads full-colour art for brands that have it and favicons for other sites", async () => {
    const src = sources();
    const images = await resolveImages(shot("nexus-ui.com", [row("google.com", { kind: "brand", id: "google" }), row("x.com", { kind: "brand", id: "x" }), row("example.org", { kind: "site", domain: "example.org" }), row("", { kind: "direct" })]), src);
    expect([...images.art.keys()]).toEqual(["google"]);
    expect(atob(images.art.get("google")!.split(",")[1]!)).toBe('<svg id="google.svg"/>');
    expect([...images.favicons.keys()].sort()).toEqual(["example.org", "nexus-ui.com"]);
    expect(images.favicons.get("example.org")).toBe("data:image/png;base64,AQI=");
    expect(images.site).toEqual({ brand: null, favicon: "data:image/png;base64,AQI=" });
  });

  it("uses a brand's own mark for a site that is a known brand, and fetches no favicon for it", async () => {
    const src = sources();
    const images = await resolveImages(shot("github.com", []), src);
    expect(images.site.brand).toBe("github");
    expect(src.favicon).not.toHaveBeenCalled();
  });

  it("reads the dark copy of a logo on dark images where there is one", async () => {
    const src = sources({ logos: vi.fn(async (f: string) => (f === "medium-dark.svg" ? "<svg dark/>" : "<svg/>")) });
    const images = await resolveImages(shot("a.io", [row("medium.com", { kind: "brand", id: "medium" })]), src);
    expect(atob(images.art.get("medium")!.split(",")[1]!)).toBe("<svg dark/>");
  });

  it("leaves out anything it cannot get, so the image falls back to paths and globes", async () => {
    const images = await resolveImages(shot("nexus-ui.com", [row("google.com", { kind: "brand", id: "google" }), row("example.org", { kind: "site", domain: "example.org" })]), sources({ logos: async () => null, favicon: async () => { throw new Error("down"); } }));
    expect(images.art.size).toBe(0);
    expect(images.favicons.size).toBe(0);
    expect(images.site).toEqual({ brand: null, favicon: null });
  });

  it("fetches nothing remote when remote icons are off", async () => {
    const images = await resolveImages(shot("nexus-ui.com", [row("example.org", { kind: "site", domain: "example.org" })]), sources({ favicon: null }));
    expect(images.favicons.size).toBe(0);
  });
});
