/**
 * Cloudflare Turnstile, the bot check on the sign-up form. Off unless both keys are set:
 * TURNSTILE_SITE_KEY is shown to the browser, TURNSTILE_SECRET_KEY stays on the server.
 * Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */

type Env = Record<string, string | undefined>;

export const TURNSTILE_FIELD = "cf-turnstile-response";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2048;
const TIMEOUT_MS = 10_000;

export interface TurnstileConfig {
  siteKey: string;
  secretKey: string;
}

/** Both keys, or null when the check is off (self-hosted or local). One key alone is a mistake: fail loudly. */
export function turnstileConfig(env: Env = process.env): TurnstileConfig | null {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim() ?? "";
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim() ?? "";
  if (!siteKey && !secretKey) return null;
  if (!siteKey || !secretKey) throw new Error("Set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY, or neither");
  return { siteKey, secretKey };
}

export type TurnstileResult = { ok: true } | { ok: false; reason: "missing" | "rejected" | "unavailable" };

/**
 * Asks Cloudflare whether the token from the form is a real, unused pass. Any network problem
 * counts as a failure ("unavailable"), so an outage cannot be used to skip the check.
 */
export async function verifyTurnstile(
  token: string,
  ip: string | undefined,
  secretKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileResult> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "missing" };
  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetchImpl(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const data = (await res.json()) as { success?: unknown; "error-codes"?: unknown };
    if (data.success === true) return { ok: true };
    const codes = Array.isArray(data["error-codes"]) ? data["error-codes"] : [];
    return { ok: false, reason: codes.includes("internal-error") ? "unavailable" : "rejected" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function turnstileMessage(reason: "missing" | "rejected" | "unavailable"): string {
  return reason === "unavailable"
    ? "We could not check that you are human. Try again in a minute."
    : "Please complete the check above the button, then try again.";
}
