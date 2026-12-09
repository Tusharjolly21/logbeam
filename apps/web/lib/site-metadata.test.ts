import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MANIFEST_ICONS } from "./brand/files";
import { siteManifest, siteMetadata, siteUrl } from "./site-metadata";

describe("siteMetadata", () => {
  it("builds absolute share-image links from LOGBEAM_APP_URL", () => {
    expect(siteMetadata({ LOGBEAM_APP_URL: "https://app.logbeam.io" }).metadataBase?.toString()).toBe("https://app.logbeam.io/");
  });

  it("falls back to the local dev server", () => {
    expect(siteUrl({}).href).toBe("http://localhost:3000/");
  });

  it("asks for large link previews and keeps the app out of search results", () => {
    const m = siteMetadata({});
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
    expect(m.robots).toEqual({ index: false });
  });
});

describe("production address at build time", () => {
  it("is given to the website's build, so pages built once link to logbeam.io and not localhost", () => {
    const deploy = readFileSync(new URL("../../../.github/workflows/deploy.yml", import.meta.url), "utf8");
    const step = deploy.slice(deploy.indexOf("- name: Deploy website"), deploy.indexOf("- name:", deploy.indexOf("- name: Deploy website") + 1));
    expect(step).toContain("cf:deploy");
    expect(step).toMatch(/LOGBEAM_APP_URL: https:\/\/logbeam\.io\n/);
  });
});

describe("siteManifest", () => {
  it("names the app, opens the dashboard and lists the icons", () => {
    const m = siteManifest();
    expect(m).toMatchObject({ name: "LogBeam", start_url: "/dashboard", display: "standalone" });
    expect(m.icons).toEqual(MANIFEST_ICONS.map((i) => ({ ...i })));
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true);
  });
});
