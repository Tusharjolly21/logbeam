/**
 * Creates (or finds) LogBeam's Dodo products and prints the DODO_PRODUCTS value.
 *
 *   DODO_API_KEY=... DODO_MODE=test node packages/billing/src/dodo/products-cli.ts
 *
 * stdout: the DODO_PRODUCTS JSON, one line, nothing else. stderr: what was created, kept and any mismatch.
 * Then it adds any missing local-currency price to every product (local-prices.ts), and opens two unpaid checkouts the
 * way the app does (US dollars, and rupees from India), exiting 1 with Dodo's reason if Dodo refuses one.
 * DODO_CHECK_EMAIL and DODO_CHECK_RETURN_URL set that checkout's email and return address.
 * The API key is read from the environment only, never from arguments, and never printed.
 */
import { DEFAULT_CATALOG } from "../plans.ts";
import { DodoLocalPricesError, syncDodoLocalPrices } from "./local-prices.ts";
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

  const local = await syncDodoLocalPrices({ apiKey, mode, catalog: DEFAULT_CATALOG, products: r.products, pauseMs: 100 });
  console.error(`Local prices: ${local.added.length} added, ${local.kept} already there.`);
  for (const w of local.warnings) console.error(`  warning: ${w}`);

  const base = {
    apiKey,
    mode,
    product: r.products[0]!,
    trialDays: DEFAULT_CATALOG.trial.days,
    customerEmail: process.env.DODO_CHECK_EMAIL?.trim() || "hello@logbeam.io",
    returnUrl: process.env.DODO_CHECK_RETURN_URL?.trim() || "https://logbeam.io/billing",
  } as const;
  let failed = false;
  for (const [label, extra] of [["US dollars", {}], ["rupees from India", { currency: "inr", country: "IN" }]] as const) {
    const check = await checkCheckout({ ...base, ...extra });
    if (check.ok) console.error(`Checkout check (${label}): Dodo opened a checkout with the trial.`);
    else {
      console.error(`Checkout check FAILED (${label}): Dodo refused a checkout (${check.status}): ${check.reason}`);
      failed = true;
    }
  }
  if (failed) process.exit(1);
  console.error("Customers can start trials.");
} catch (e) {
  console.error(e instanceof DodoSetupError || e instanceof DodoLocalPricesError ? `Dodo setup failed: ${e.message}` : e);
  process.exit(1);
}
