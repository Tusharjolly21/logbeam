import { mcpHandler } from "@/lib/mcp";

// Read-only MCP endpoint for Claude, Cursor, Codex and other MCP clients. Auth is a bearer access token.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => mcpHandler()(req);
export { handle as POST, handle as GET, handle as DELETE };
