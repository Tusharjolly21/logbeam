import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = new URL("../../app/admin/", import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

describe("admin area gate", () => {
  const entries = files(root).filter((f) =>
    /\/(page|layout|route)\.tsx?$/.test(f),
  );

  it("has pages to guard", () => {
    expect(entries.length).toBeGreaterThan(3);
  });

  // A page is only as safe as its own check: layouts are not re-run for every request, and a route ignores them.
  it.each(entries.map((f) => [f.slice(root.length)]))(
    "%s checks the admin itself",
    (rel) => {
      const src = readFileSync(join(root, rel), "utf8");
      const guarded = /\.(tsx)$/.test(rel)
        ? /await requireAdmin\(\)/.test(src)
        : /if \(!\(await adminOrNull\(\)\)\) return new Response\("Not found", \{ status: 404 \}\)/.test(
            src,
          );
      expect(guarded).toBe(true);
    },
  );
});
