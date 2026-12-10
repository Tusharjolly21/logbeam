import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Guards a layout bug that made phone banners unreadable (Dec 10: the time zone prompt's text ran down the screen
 * one word per line). In a `flex-wrap` row, a child sized `flex-1` with no minimum width starts at 0 wide, so the
 * row never wraps: the buttons beside it keep their width and squeeze it to a single word. A block that should push
 * its buttons onto the next line on a narrow screen needs a starting width: `grow basis-64`, or `flex-1` with a
 * real `min-w-*`.
 */
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** A wrapping row's opening tag, and what follows it up to its first closing div. */
const WRAP_ROW = /className=\{?["`]([^"`]*)["`]\}?\s*>((?:(?!<\/div>)[\s\S]){0,600})/g;
const CLASSES = /className=\{?["`]([^"`]*)["`]/g;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" || e.name.startsWith(".") ? [] : tsxFiles(path);
    return e.name.endsWith(".tsx") ? [path] : [];
  });
}

/** True for a class list that grows from nothing: `flex-1` with no minimum width and no basis. */
function growsFromZero(classes: string): boolean {
  const list = classes.split(/\s+/);
  return list.includes("flex-1") && !list.some((c) => /^(?:min-w-(?!0$)|basis-)/.test(c));
}

/** "components/x.tsx:24" for each wrapping row holding a block that grows from nothing. */
function squeezedRows(source: string, file: string): string[] {
  const found: string[] = [];
  for (const row of source.matchAll(WRAP_ROW)) {
    if (!row[1]!.split(/\s+/).includes("flex-wrap")) continue;
    if ([...row[2]!.matchAll(CLASSES)].some((c) => growsFromZero(c[1]!))) found.push(`${file}:${source.slice(0, row.index).split("\n").length}`);
  }
  return found;
}

describe("wrapping rows", () => {
  it("spots a flex-1 block that would never let its row wrap", () => {
    const row = (cls: string) => `<div className="flex flex-wrap gap-3">\n  <Icon />\n  <div className="${cls}">text</div>\n  <button>Go</button>\n</div>`;
    expect(squeezedRows(row("flex min-w-0 flex-1 gap-3"), "x.tsx")).toEqual(["x.tsx:1"]);
    expect(squeezedRows(row("min-w-0 grow basis-64"), "x.tsx")).toEqual([]);
    expect(squeezedRows(row("min-w-[12rem] flex-1"), "x.tsx")).toEqual([]);
    expect(squeezedRows(`<div className="flex gap-3">\n  <div className="min-w-0 flex-1">text</div>\n</div>`, "x.tsx")).toEqual([]);
  });

  it("no component has a wrapping row that squeezes its text", () => {
    const found = ["components", "app"].flatMap((dir) => tsxFiles(join(ROOT, dir)).flatMap((f) => squeezedRows(readFileSync(f, "utf8"), relative(ROOT, f))));
    expect(found).toEqual([]);
  });
});
