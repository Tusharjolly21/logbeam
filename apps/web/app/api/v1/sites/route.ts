import { statsApi } from "@/lib/mcp";

// The sites an access token can read, for the Stats API (lib/stats-api.ts).
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => statsApi()(req, "sites");
export { handle as GET, handle as POST };
