import { headers } from "next/headers";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { clientIp } from "@/lib/auth-core";
import { getExclusionStore } from "@/lib/exclusions";
import { noteOwnNetwork } from "@/lib/own-visits";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/own-network: the signed-in dashboard calls this every few minutes, so the network this browser is on now
 * stays left out of the workspace's sites that leave out their team automatically (Excluded traffic). The address is
 * read from the request, never from the body. 204 either way: the page has nothing to show for it.
 */
export async function POST(): Promise<Response> {
  const session = await currentSession();
  if (!session) return new Response(null, { status: 401 });
  confirmEmailFirst(session.user);
  try {
    const list = await sites().list(session.workspace.id);
    await noteOwnNetwork(getExclusionStore(), list.map((s) => s.id), clientIp(await headers()));
  } catch (e) {
    console.error("own network note failed", e);
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
