import { notesApi } from "@/lib/mcp";

// Adds chart notes from deploy pipelines and scripts. Auth is a bearer access token that can add notes.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => notesApi()(req);
export { handle as POST, handle as GET };
