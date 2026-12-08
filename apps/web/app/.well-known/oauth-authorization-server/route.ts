import { oauth } from "@/lib/oauth";
import { metadataResponse, preflight } from "@/lib/oauth-core";

export const dynamic = "force-dynamic";

/** RFC 8414 authorization server metadata: where to register, sign in and get tokens. */
export const GET = () => metadataResponse(oauth().authorizationServerMetadata());
export const OPTIONS = preflight;
