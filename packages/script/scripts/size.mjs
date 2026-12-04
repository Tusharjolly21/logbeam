// Fails the build if the script-tag bundle grows past the 2 KB gzipped budget in the spec.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const file = new URL("../dist/script.js", import.meta.url);
const bytes = gzipSync(readFileSync(file), { level: 9 }).length;
const budget = 2048;
console.log(`dist/script.js: ${bytes} bytes gzipped (budget ${budget})`);
if (bytes > budget) process.exit(1);
