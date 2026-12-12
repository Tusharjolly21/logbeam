/**
 * Creates (or finds) LogBeam's Polar products and prints the POLAR_PRODUCTS value.
 *
 *   POLAR_ACCESS_TOKEN=... POLAR_MODE=sandbox node packages/billing/src/polar/products-cli.ts
 *
 * stdout: the POLAR_PRODUCTS JSON, one line, nothing else. stderr: what was created, kept and any mismatch.
 * Then it opens one unpaid checkout the way the app does and exits 1 with Polar's reason if Polar refuses it.
 * POLAR_CHECK_EMAIL and POLAR_CHECK_RETURN_URL set that checkout's email and return address.
 * The token is read from the environment only, never from arguments, and never printed.
 */
import { DEFAULT_CATALOG } from "../plans.ts";
import { checkCheckout, PolarSetupError, syncPolarProducts } from "./products.ts";

const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim();
const mode = process.env.POLAR_MODE?.trim() || "sandbox";
if (!accessToken) {
  console.error("Set POLAR_ACCESS_TOKEN (Polar dashboard: Settings > Access Tokens).");
  process.exit(2);
}
if (mode !== "sandbox" && mode !== "production") {
  console.error('POLAR_MODE must be "sandbox" or "production".');
  process.exit(2);
}

try {
  const r = await syncPolarProducts({ accessToken, mode, catalog: DEFAULT_CATALOG });
  console.error(`Polar ${mode}: ${r.created.length} created, ${r.kept.length} already there.`);
  for (const k of r.created) console.error(`  created ${k}`);
  for (const w of r.warnings) console.error(`  warning: ${w}`);
  console.log(JSON.stringify(r.products));
  const check = await checkCheckout({
    accessToken,
    mode,
    product: r.products[0]!,
    trialDays: DEFAULT_CATALOG.trial.days,
    customerEmail: process.env.POLAR_CHECK_EMAIL?.trim() || "hello@logbeam.io",
    successUrl: process.env.POLAR_CHECK_RETURN_URL?.trim() || "https://logbeam.io/billing",
  });
  if (check.ok) {
    console.error("Checkout check: Polar opened a checkout with the trial. Customers can start trials.");
  } else {
    console.error(`Checkout check FAILED: Polar refused a checkout (${check.status}): ${check.reason}`);
    process.exit(1);
  }
} catch (e) {
  console.error(e instanceof PolarSetupError ? `Polar setup failed: ${e.message}` : e);
  process.exit(1);
}
