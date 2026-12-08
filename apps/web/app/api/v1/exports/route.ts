import { warehouseApi } from "@/lib/warehouse";

// A site's nightly warehouse export, with an access token. See README "Warehouse export".
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: Request) => warehouseApi()(req);
export { handle as GET, handle as POST };
