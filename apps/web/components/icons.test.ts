import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import * as icons from "./icons";
import { Icon } from "./landing/icon";

/** Every source file of the web app, outside build output and dependencies. */
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) out.push(path);
  }
  return out;
}

describe("icons", () => {
  it("draws the assistant and insight icons as monochrome line art", () => {
    for (const Svg of [icons.AssistantIcon, icons.BulbIcon]) {
      const html = renderToStaticMarkup(createElement(Svg));
      expect(html).toContain('stroke="currentColor"');
      expect(html).toContain('fill="none"');
      expect(html).toContain("<path");
    }
  });

  it("serves the same icons by name on public pages", () => {
    expect(renderToStaticMarkup(createElement(Icon, { name: "assistant" }))).toBe(renderToStaticMarkup(createElement(icons.AssistantIcon)));
    expect(renderToStaticMarkup(createElement(Icon, { name: "bulb" }))).toBe(renderToStaticMarkup(createElement(icons.BulbIcon)));
  });

  // Tushar asked for the sparkle to go everywhere (Dec 10): no icon, name or drawing of it may come back.
  it("has no sparkle icon anywhere in the app", () => {
    expect(Object.keys(icons).filter((k) => /sparkle/i.test(k))).toEqual([]);
    const root = join(__dirname, "..");
    const offenders = sources(root).filter((f) => /SparkleIcon|name="sparkle"|icon: "sparkle"|"sparkle"/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
