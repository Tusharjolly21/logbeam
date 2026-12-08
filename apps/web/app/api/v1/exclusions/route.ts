import { exclusionsApi } from "@/lib/mcp";

// Lists and adds a site's exclusion rules (traffic the collector drops). Auth is a bearer access token.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => exclusionsApi()(req);
export { handle as GET, handle as POST };
