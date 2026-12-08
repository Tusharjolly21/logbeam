/** The authorization request fields carried from the URL through the consent form. */
export const AUTHORIZE_PARAMS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

export function pickParams(get: (key: string) => unknown): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of AUTHORIZE_PARAMS) {
    const v = get(k);
    if (typeof v === "string" && v.length <= 2000) out[k] = v;
  }
  return out;
}
