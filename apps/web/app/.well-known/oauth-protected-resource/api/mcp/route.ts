import { oauth } from "@/lib/oauth";
import { metadataResponse, preflight } from "@/lib/oauth-core";

export const dynamic = "force-dynamic";

/** RFC 9728 protected resource metadata for /api/mcp, where the MCP endpoint's 401 points. */
export const GET = () => metadataResponse(oauth().protectedResourceMetadata());
export const OPTIONS = preflight;
