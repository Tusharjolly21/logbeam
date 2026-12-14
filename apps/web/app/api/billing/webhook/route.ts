import { billing } from "@/lib/billing";
import { webhookResponse } from "@/lib/billing-core";

export const dynamic = "force-dynamic";

/**
 * Billing webhook endpoint for every configured payment provider (Dodo and Polar post here): the one whose signing
 * secret verifies the delivery handles it. The signature is checked over the raw body, so read it as text, never as JSON.
 */
export async function POST(request: Request): Promise<Response> {
  const result = await billing().service.handleWebhook(request.headers, await request.text());
  if (!result.ok && result.error !== "invalid_signature") console.warn("[billing] webhook rejected", result.error);
  const { status, body } = webhookResponse(result);
  return Response.json(body, { status });
}
