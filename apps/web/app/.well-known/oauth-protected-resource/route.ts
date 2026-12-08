import { oauth } from "@/lib/oauth";
import { metadataResponse, preflight } from "@/lib/oauth-core";

export const dynamic = "force-dynamic";

/** RFC 9728 protected resource metadata for the MCP endpoint (root form, which some clients try). */
export const GET = () => metadataResponse(oauth().protectedResourceMetadata());
export const OPTIONS = preflight;
