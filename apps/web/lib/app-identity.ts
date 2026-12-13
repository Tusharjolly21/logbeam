import { redirectTarget } from "@logbeam/oauth";
import { brandForApp, type BrandId } from "@/lib/icons/brands";

/** Where each known app's web redirect URIs live. A code sent anywhere else cannot be that app's. */
const APP_HOSTS: Partial<Record<BrandId, readonly string[]>> = {
  claude: ["claude.ai", "claude.com", "anthropic.com"],
  cursor: ["cursor.com", "cursor.sh"],
  chatgpt: ["chatgpt.com", "openai.com"],
  gemini: ["google.com"],
  perplexity: ["perplexity.ai"],
};

const onHost = (host: string, domains: readonly string[]) => domains.some((d) => host === d || host.endsWith(`.${d}`));

/**
 * What LogBeam can say about who an app is. Anyone can register an app and call it "Claude", so the
 * name alone proves nothing; the redirect URIs do, because the code only ever goes there.
 * - "verified": the name is a known app's and every web address it registered is that app's own (or it
 *   only returns to an app on the user's computer, which nobody else can receive). Show its logo.
 * - "mismatch": the name is a known app's but a web address is someone else's. Warn, no logo.
 * - "unknown": a name we have no logo for. Show a plain icon; the name is the app's own claim.
 */
export type AppIdentity = { kind: "verified"; brand: BrandId } | { kind: "mismatch"; claimed: BrandId; hosts: string[] } | { kind: "unknown" };

export function appIdentity(name: string, redirectUris: readonly string[]): AppIdentity {
  const brand = brandForApp(name);
  if (!brand) return { kind: "unknown" };
  const domains = APP_HOSTS[brand] ?? [];
  const targets = redirectUris.map(redirectTarget);
  const foreign = [...new Set(targets.flatMap((t) => (t?.kind === "web" && !onHost(t.host, domains) ? [t.host] : [])))];
  if (foreign.length > 0 || targets.some((t) => t === null) || targets.length === 0) return { kind: "mismatch", claimed: brand, hosts: foreign };
  return { kind: "verified", brand };
}
