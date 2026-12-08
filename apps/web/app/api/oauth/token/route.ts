import { oauth } from "@/lib/oauth";
import { handleToken, preflight } from "@/lib/oauth-core";

export const dynamic = "force-dynamic";

/** OAuth token endpoint: authorization codes (with PKCE) and rotating refresh tokens. */
export async function POST(request: Request): Promise<Response> {
  return handleToken(request, { oauth: oauth() });
}
export const OPTIONS = preflight;
