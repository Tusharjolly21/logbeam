import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const web = join(__dirname, "..");
const read = (path: string) => readFileSync(join(web, path), "utf8");

describe("self-hosted Inter", () => {
  it("points next/font at a woff2 file that is installed", () => {
    const src = read("lib/font.ts").match(/path: "([^"]+)"/)?.[1];
    expect(src).toBeDefined();
    expect(src).toMatch(/\.woff2$/);
    expect(existsSync(join(web, "lib", src as string))).toBe(true);
  });

  it("puts the preloaded font first in both type stacks", () => {
    const css = read("app/globals.css");
    for (const token of ["--font-sans", "--font-display"]) {
      expect(css).toMatch(new RegExp(`${token}: var\\(--font-inter\\),`));
    }
  });

  it("sets the font variable on the root element", () => {
    expect(read("app/layout.tsx")).toMatch(/<html[^>]*className=\{inter\.variable\}/);
  });
});
