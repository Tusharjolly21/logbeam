import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { privacyStore } from "@/lib/privacy";
import { handlePrivacyExport } from "@/lib/privacy/handler";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/sites/<siteId>/privacy/export?kind=user|visitor&id=…: one person's stored data as a JSON file. Owners and admins. */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const session = await currentSession();
  if (session) confirmEmailFirst(session.user);
  return handlePrivacyExport({
    role: session?.workspace.role ?? null,
    siteId,
    findSite: async (id) => (session ? sites().get(session.workspace.id, id) : null),
    store: privacyStore,
    query: new URL(request.url).searchParams,
    now: new Date(),
  });
}
