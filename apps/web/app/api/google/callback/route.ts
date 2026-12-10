import { NextResponse } from "next/server";
import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { searchConsole } from "@/lib/search-console";
import { callbackTarget } from "@/lib/search-console/callback";
import { STATE_COOKIE } from "@/lib/search-console/state";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";

/**
 * GET /api/google/callback: Google sends people back here after its consent screen. The one address registered in
 * the Google Cloud OAuth client (LOGBEAM_APP_URL + this path).
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const cookie = request.headers.get("cookie") ?? "";
  const nonce = cookie
    .split(/;\s*/)
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1);
  const user = await currentUser();
  const result = await searchConsole().finish({
    state: url.searchParams.get("state"),
    nonce,
    code: url.searchParams.get("code"),
    error: url.searchParams.get("error"),
    userId: user?.id ?? null,
    canEdit: async (siteId) => {
      if (!user) return null;
      const workspace = await getCurrentWorkspace();
      if (workspace.role === "viewer") return null;
      const site = await sites().get(workspace.id, siteId);
      return site ? { domain: site.domain } : null;
    },
  });
  const res = NextResponse.redirect(new URL(callbackTarget(result), request.url), 303);
  res.cookies.set(STATE_COOKIE, "", { path: "/api/google", maxAge: 0 });
  return res;
}
