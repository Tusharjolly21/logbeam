import { statsApi } from "@/lib/mcp";

// The public Stats API (lib/stats-api.ts): read-only reports for a bearer access token that can read.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = async (req: Request, { params }: { params: Promise<{ report: string }> }) => statsApi()(req, (await params).report);
export { handle as GET, handle as POST };
