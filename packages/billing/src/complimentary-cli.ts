/**
 * Gives the workspaces someone owns a complimentary plan (see complimentary.ts). Used by the "Free plan",
 * "Polar setup" and "Dodo setup" workflows; bundled with esbuild first (it imports the package's extensionless modules):
 *
 *   pnpm --filter @logbeam/script exec esbuild ../billing/src/complimentary-cli.ts --bundle --platform=node \
 *     --format=esm --packages=external --outfile=../billing/.complimentary.mjs
 *   DATABASE_URL=... GRANT_EMAIL=you@example.com [GRANT_PLAN=20m] node packages/billing/.complimentary.mjs
 *
 * GRANT_PLAN defaults to the largest plan. Prints one line per workspace; exits 1 when the address owns no workspace.
 */
import pg from "pg";
import { DEFAULT_CATALOG } from "./plans";
import { grantComplimentaryPlan, GrantError } from "./complimentary";

const url = process.env.DATABASE_URL?.trim();
const email = process.env.GRANT_EMAIL?.trim();
const planId = process.env.GRANT_PLAN?.trim() || DEFAULT_CATALOG.plans.at(-1)!.id;
if (!url || !email) {
  console.error("Set DATABASE_URL (the Postgres direct address) and GRANT_EMAIL (the owner's sign-in address).");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const results = await grantComplimentaryPlan(client, { email, planId, catalog: DEFAULT_CATALOG });
  const words = { granted: "now has the free plan", unchanged: "already had the free plan", kept_paid: "pays through Dodo, left as it is" } as const;
  for (const r of results) console.log(`${r.workspaceName}: ${words[r.outcome]} (${planId})`);
} catch (e) {
  console.error(e instanceof GrantError ? e.message : e);
  process.exitCode = 1;
} finally {
  await client.end();
}
