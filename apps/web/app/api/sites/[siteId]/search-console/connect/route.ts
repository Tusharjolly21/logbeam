import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { searchConsole } from "@/lib/search-console";
import { STATE_COOKIE, STATE_TTL_MS } from "@/lib/search-console/state";
import { editableSite } from "@/lib/site-access";

export const dynamic = "force-dynamic";

/**
 * GET /api/sites/<siteId>/search-console/connect: the "Connect Google" button. Sends someone who may change the site to
 * Google's consent screen (read-only Search Console), with a signed state and a nonce cookie that the callback checks.
 */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const access = await editableSite(siteId);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });
  const settings = new URL(`/dashboard/${access.siteId}/settings/search-console`, request.url);
  const start = searchConsole().start({ siteId: access.siteId, userId: user.id });
  if (!start) {
    settings.searchParams.set("google", "unavailable");
    return NextResponse.redirect(settings, 303);
  }
  const res = NextResponse.redirect(start.url, 303);
  res.cookies.set(STATE_COOKIE, start.nonce, {
    httpOnly: true,
    // Lax: sent on the top-level GET back from accounts.google.com.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/google",
    maxAge: STATE_TTL_MS / 1000,
  });
  return res;
}
