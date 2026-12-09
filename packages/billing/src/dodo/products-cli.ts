/**
 * Creates (or finds) LogBeam's Dodo products and prints the DODO_PRODUCTS value.
 *
 *   DODO_API_KEY=... DODO_MODE=test node packages/billing/src/dodo/products-cli.ts
 *
 * stdout: the DODO_PRODUCTS JSON, one line, nothing else. stderr: what was created, kept and any mismatch.
 * Then it opens one unpaid checkout the way the app does and exits 1 with Dodo's reason if Dodo refuses it.
 * DODO_CHECK_EMAIL and DODO_CHECK_RETURN_URL set that checkout's email and return address.
 * The API key is read from the environment only, never from arguments, and never printed.
 */
import { DEFAULT_CATALOG } from "../plans.ts";
import { checkCheckout, DodoSetupError, syncDodoProducts } from "./products.ts";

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
  const check = await checkCheckout({
    apiKey,
    mode,
    product: r.products[0]!,
    trialDays: DEFAULT_CATALOG.trial.days,
    customerEmail: process.env.DODO_CHECK_EMAIL?.trim() || "hello@logbeam.io",
    returnUrl: process.env.DODO_CHECK_RETURN_URL?.trim() || "https://logbeam.io/billing",
  });
  if (check.ok) {
    console.error("Checkout check: Dodo opened a checkout with the trial. Customers can start trials.");
  } else {
    console.error(`Checkout check FAILED: Dodo refused a checkout (${check.status}): ${check.reason}`);
    process.exit(1);
  }
} catch (e) {
  console.error(e instanceof DodoSetupError ? `Dodo setup failed: ${e.message}` : e);
  process.exit(1);
}
