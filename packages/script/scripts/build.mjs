// Builds everything the npm package ships, from a clean dist/:
//   dist/script.js   the script-tag build (IIFE, minified), also served from the CDN
//   dist/vitals.js   the optional web vitals add-on for the script tag (IIFE, minified)
//   dist/scroll.js   the optional scroll depth add-on for the script tag (IIFE, minified)
//   dist/problems.js the optional site problems add-on for the script tag (IIFE, minified)
//   dist/esm/        ES module + type declarations, for bundlers and `import`
//   dist/cjs/        CommonJS + type declarations, for `require` (its own package.json marks it as CommonJS)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { minify } from "terser";

const root = new URL("..", import.meta.url);
const dist = new URL("dist/", root);
const require = createRequire(import.meta.url);

rmSync(dist, { recursive: true, force: true });

const common = { bundle: true, target: "es2017", absWorkingDir: root.pathname, logLevel: "warning" };
await build({ ...common, entryPoints: ["src/embed.ts"], format: "iife", minify: true, target: "es2020", outfile: "dist/script.js" });
await build({ ...common, entryPoints: ["src/vitals-embed.ts"], format: "iife", minify: true, target: "es2020", outfile: "dist/vitals.js" });
await build({ ...common, entryPoints: ["src/scroll-embed.ts"], format: "iife", minify: true, target: "es2020", outfile: "dist/scroll.js" });
await build({ ...common, entryPoints: ["src/problems-embed.ts"], format: "iife", minify: true, target: "es2020", outfile: "dist/problems.js" });
// esbuild bundles and minifies; a second pass with terser's compressor, which inlines and folds more, keeps the
// tracker under its 2 KB budget (about 60 bytes gzipped smaller than esbuild alone).
for (const name of ["script.js", "vitals.js", "scroll.js", "problems.js"]) {
  const file = new URL(name, dist);
  const out = await minify(readFileSync(file, "utf8"), { ecma: 2020, compress: { passes: 3 }, mangle: true });
  writeFileSync(file, out.code);
}
await build({ ...common, entryPoints: ["src/index.ts"], format: "esm", outfile: "dist/esm/index.js" });
await build({ ...common, entryPoints: ["src/index.ts"], format: "cjs", outfile: "dist/cjs/index.js" });

const tsc = require.resolve("typescript/bin/tsc");
execFileSync(process.execPath, [tsc, "-p", "tsconfig.build.json"], { cwd: root, stdio: "inherit" });

// Same declarations for CommonJS: inside dist/cjs they are read as CommonJS because of the package.json below.
mkdirSync(new URL("cjs/", dist), { recursive: true });
for (const f of readdirSync(new URL("esm/", dist))) if (f.endsWith(".d.ts")) copyFileSync(new URL(`esm/${f}`, dist), new URL(`cjs/${f}`, dist));
writeFileSync(new URL("cjs/package.json", dist), '{ "type": "commonjs" }\n');
console.log("built dist/script.js, dist/vitals.js, dist/scroll.js, dist/problems.js, dist/esm, dist/cjs");
