// Checks the npm package as it would be published, without publishing it:
// packs it with pnpm (which applies publishConfig), then installs the tarball into a scratch
// project and loads it the ways users will: ESM import, CommonJS require, and TypeScript with
// Node16 resolution from both module systems. Run after the build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pkgDir = new URL("..", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const failures = [];
const check = (ok, message) => void (ok || failures.push(message));

const source = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
check(!source.private, "package.json must not be private");
check(/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(source.version), `version ${source.version} is not semver`);
check(source.version !== "0.0.0", "version is still 0.0.0");
for (const [name, range] of Object.entries(source.dependencies ?? {})) check(!String(range).startsWith("workspace:"), `dependency ${name} points into the workspace`);

const work = mkdtempSync(join(tmpdir(), "logbeam-pack-"));
try {
  execFileSync("pnpm", ["pack", "--pack-destination", work], { cwd: pkgDir, stdio: "pipe" });
  const tarball = readdirSync(work).find((f) => f.endsWith(".tgz"));
  const app = join(work, "app");
  const installed = join(app, "node_modules", "@logbeam", "script");
  mkdirSync(installed, { recursive: true });
  execFileSync("tar", ["-xzf", join(work, tarball), "-C", installed, "--strip-components=1"]);

  const files = execFileSync("tar", ["-tzf", join(work, tarball)], { encoding: "utf8" }).trim().split("\n").map((f) => f.replace(/^package\//, ""));
  for (const f of ["README.md", "LICENSE", "CHANGELOG.md", "package.json", "dist/script.js", "dist/vitals.js", "dist/scroll.js", "dist/problems.js"]) check(files.includes(f), `tarball is missing ${f}`);
  check(!files.some((f) => f.startsWith("src/") || /\.test\.|testing\.d\.ts|embed\.d\.ts/.test(f)), `tarball has source or test files: ${files.join(", ")}`);

  const packed = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  check(!packed.main.startsWith("src/"), `published main points at source: ${packed.main}`);
  const targets = [];
  const collect = (v) => (typeof v === "string" ? targets.push(v) : Object.values(v).forEach(collect));
  collect(packed.exports);
  for (const t of targets) check(existsSync(join(installed, t)), `exports target ${t} is not in the tarball`);

  const expected = ["init", "track", "identify", "page", "reset", "setConsent", "flush", "visitorId", "getLogBeam", "createLogBeam", "autoTrack"];
  writeFileSync(join(app, "esm.mjs"), `import * as m from "@logbeam/script"; console.log(JSON.stringify(Object.keys(m)));`);
  writeFileSync(join(app, "cjs.cjs"), `console.log(JSON.stringify(Object.keys(require("@logbeam/script"))));`);
  for (const file of ["esm.mjs", "cjs.cjs"]) {
    const names = JSON.parse(execFileSync(process.execPath, [file], { cwd: app, encoding: "utf8" }));
    for (const n of expected) check(names.includes(n), `${file}: ${n} is not exported`);
  }
  const resolvedScript = execFileSync(process.execPath, ["-e", `console.log(require.resolve("@logbeam/script/script.js"))`], { cwd: app, encoding: "utf8" }).trim();
  check(resolvedScript.endsWith("dist/script.js"), "@logbeam/script/script.js does not resolve");

  // Types, the way a TypeScript user on Node16 resolution sees them from ESM and from CommonJS.
  const usage = `
    const lb = init({ projectKey: "lb_live_x", collectionMode: "product" });
    const id: string | undefined = track("signup_completed", { plan: "pro" });
    const opts: InitOptions = { projectKey: "k", autoTrack: false };
    // @ts-expect-error collectionMode only accepts "private" or "product"
    init({ projectKey: "k", collectionMode: "everything" });
    void lb; void id; void opts;`;
  writeFileSync(join(app, "types-esm.mts"), `import { init, track, type InitOptions } from "@logbeam/script";${usage}`);
  writeFileSync(join(app, "types-cjs.cts"), `import { init, track, type InitOptions } from "@logbeam/script";${usage}`);
  writeFileSync(join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: { module: "Node16", moduleResolution: "Node16", strict: true, noEmit: true, lib: ["ES2022", "DOM"], types: [] }, files: ["types-esm.mts", "types-cjs.cts"] }));
  try {
    execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "-p", app], { encoding: "utf8" });
  } catch (e) {
    failures.push(`types do not check from a Node16 project:\n${e.stdout}`);
  }

  console.log(`${tarball}: ${files.length} files`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`package check failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("package check passed");
