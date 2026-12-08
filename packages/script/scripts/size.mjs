// Fails the build if a script-tag bundle grows past its gzipped budget: 2 KB for the tracker (in the
// spec), 1 KB for the optional web vitals add-on, 512 B for the scroll depth add-on.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
let over = false;
for (const [name, budget] of [["script.js", 2048], ["vitals.js", 1024], ["scroll.js", 512]]) {
  const bytes = gzipSync(readFileSync(new URL(`../dist/${name}`, import.meta.url)), { level: 9 }).length;
  console.log(`dist/${name}: ${bytes} bytes gzipped (budget ${budget})`);
  if (bytes > budget) over = true;
}
if (over) process.exit(1);
