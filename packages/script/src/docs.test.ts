/**
 * Keeps the install guides in docs/install honest: every name they import from @logbeam/script
 * exists, every option they pass to init() is a real option, every data- attribute on a script
 * tag is one the script reads, and every relative link (with its #anchor) resolves.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import * as pkg from "./index";

const here = dirname(new URL(import.meta.url).pathname);
const docsDir = join(here, "../../../docs/install");
const guides = readdirSync(docsDir).filter((f) => f.endsWith(".md"));
const read = (f: string) => readFileSync(join(docsDir, f), "utf8");
const source = (f: string) => readFileSync(join(here, f), "utf8");

const codeBlocks = (md: string) => [...md.matchAll(/```[\w-]*\n([\s\S]*?)```/g)].map((m) => m[1]!);

/** Property names declared in an interface body of a source file. */
function interfaceKeys(file: string, name: string): string[] {
  const body = source(file).match(new RegExp(`interface ${name}[^{]*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
  return [...body.matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1]!);
}

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes. */
const anchors = (md: string) =>
  new Set([...md.matchAll(/^#+ (.+)$/gm)].map((m) => m[1]!.trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s/g, "-")));

describe("install guides", () => {
  it("exist for the core frameworks", () => {
    for (const f of ["react.md", "nextjs.md", "vue.md", "nuxt.md", "svelte.md", "sveltekit.md", "astro.md", "script-tag.md", "self-hosting-the-script.md"]) expect(guides).toContain(f);
  });

  it.each(guides)("%s imports only names the package exports", (f) => {
    const typeExports = source("index.ts").match(/export type \{([^}]*)\}/g)!.join(",");
    for (const block of codeBlocks(read(f))) {
      for (const m of block.matchAll(/import \{([^}]*)\} from "@logbeam\/script"/g)) {
        for (const raw of m[1]!.split(",").map((s) => s.trim()).filter(Boolean)) {
          if (raw.startsWith("type ")) expect(typeExports, `${f}: ${raw}`).toContain(raw.slice(5));
          else expect(pkg, `${f}: ${raw}`).toHaveProperty(raw);
        }
      }
    }
  });

  it.each(guides)("%s passes only real options to init()", (f) => {
    const known = new Set([...interfaceKeys("core.ts", "LogBeamOptions"), ...interfaceKeys("init.ts", "InitOptions")]);
    expect(known).toContain("projectKey");
    for (const block of codeBlocks(read(f))) {
      for (const m of block.matchAll(/\binit\(\{([^}]*)\}\)/g)) {
        for (const key of m[1]!.matchAll(/(\w+):/g)) expect(known, `${f}: init option ${key[1]}`).toContain(key[1]);
      }
    }
  });

  it.each(guides)("%s uses only data- attributes the script reads", (f) => {
    const read_ = new Set([...source("embed.ts").matchAll(/\bd\.(\w+)/g)].map((m) => m[1]!));
    for (const block of codeBlocks(read(f)).filter((b) => b.includes("script.js") && b.includes("<script"))) {
      for (const m of block.matchAll(/\bdata-(\w+)=/g)) expect(read_, `${f}: data-${m[1]}`).toContain(m[1]);
    }
  });

  it.each(guides)("%s links only to guides and headings that exist", (f) => {
    for (const m of read(f).matchAll(/\]\(\.\/([\w.-]+\.md)(?:#([\w-]+))?\)/g)) {
      const [, target, anchor] = m;
      expect(existsSync(join(docsDir, target!)), `${f} links to ${target}`).toBe(true);
      if (anchor) expect(anchors(read(target!)), `${f} links to ${target}#${anchor}`).toContain(anchor);
    }
    for (const m of read(f).matchAll(/\]\(#([\w-]+)\)/g)) expect(anchors(read(f)), `${f} links to #${m[1]}`).toContain(m[1]);
  });
});
