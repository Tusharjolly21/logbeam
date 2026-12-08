import { alertsApi } from "@/lib/alerts";

// Lists and adds a site's traffic alerts (lib/alerts/api.ts). Auth is a bearer access token.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => alertsApi()(req);
export { handle as GET, handle as POST };
