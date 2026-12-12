import { alertRecipients, isRecipientToken } from "@/lib/alert-emails";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe (RFC 8058): the inbox's own Unsubscribe button POSTs here with the link from an alert's
 * List-Unsubscribe header. The token is the only credential, and it only stops one address for one site. Answers the
 * same whether or not the address was still on.
 */
export async function POST(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token");
  if (!isRecipientToken(token)) return Response.json({ error: "Invalid link" }, { status: 400 });
  await alertRecipients().stop(token);
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
