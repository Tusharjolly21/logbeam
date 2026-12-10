// Fills public/ with what cdn.logbeam.io serves: packages/script/dist/{script,vitals,scroll,problems}.js and _headers.
// Run `pnpm --filter @logbeam/script build` first (`pnpm cf:deploy` does both).
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { HEADERS_FILE, SCRIPT_FILES, checkScript } from "../src/files.ts";

const dist = new URL("../../../packages/script/dist/", import.meta.url);
const out = new URL("../public/", import.meta.url);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const name of SCRIPT_FILES) {
  const src = new URL(name, dist);
  const problem = checkScript(name, existsSync(src) ? readFileSync(src, "utf8") : null);
  if (problem) {
    console.error(`cdn: ${problem}`);
    process.exit(1);
  }
  copyFileSync(src, new URL(name, out));
}
writeFileSync(new URL("_headers", out), HEADERS_FILE);
console.log(`cdn: public/ has ${SCRIPT_FILES.join(", ")} and _headers`);
