/**
 * Creates (or finds) LogBeam's Dodo products and prints the DODO_PRODUCTS value.
 *
 *   DODO_API_KEY=... DODO_MODE=test node packages/billing/src/dodo/products-cli.ts
 *
 * stdout: the DODO_PRODUCTS JSON, one line, nothing else. stderr: what was created, kept and any mismatch.
 * The API key is read from the environment only, never from arguments, and never printed.
 */
import { DEFAULT_CATALOG } from "../plans.ts";
import { DodoSetupError, syncDodoProducts } from "./products.ts";

const apiKey = process.env.DODO_API_KEY?.trim();
const mode = process.env.DODO_MODE?.trim() || "test";
if (!apiKey) {
  console.error("Set DODO_API_KEY (from the Dodo dashboard: Developer > API Keys).");
  process.exit(2);
}
if (mode !== "test" && mode !== "live") {
  console.error('DODO_MODE must be "test" or "live".');
  process.exit(2);
}

try {
  const r = await syncDodoProducts({ apiKey, mode, catalog: DEFAULT_CATALOG });
  console.error(`Dodo ${mode} mode: ${r.created.length} created, ${r.kept.length} already there.`);
  for (const k of r.created) console.error(`  created ${k}`);
  for (const w of r.warnings) console.error(`  warning: ${w}`);
  console.log(JSON.stringify(r.products));
} catch (e) {
  console.error(e instanceof DodoSetupError ? `Dodo setup failed: ${e.message}` : e);
  process.exit(1);
}
