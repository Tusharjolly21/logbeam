import { clientIp } from "@/lib/auth-core";
import { oauth, registerLimiter } from "@/lib/oauth";
import { handleRegister, preflight } from "@/lib/oauth-core";

export const dynamic = "force-dynamic";

/** Dynamic Client Registration (RFC 7591) for MCP clients such as Claude.ai. Public clients only. */
export async function POST(request: Request): Promise<Response> {
  return handleRegister(request, { oauth: oauth(), limiter: registerLimiter(), ip: clientIp(request.headers) });
}
export const OPTIONS = preflight;
