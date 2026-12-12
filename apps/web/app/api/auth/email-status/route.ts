import { currentUser } from "@/lib/auth";
import { emailStatusResponse } from "@/lib/email-status";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/email-status: whether the signed-in user's address is confirmed yet. Read-only and about this
 * session alone: opening the link on a phone confirms the address, and the computer's existing session sees it
 * here. No session is ever created for the other device.
 */
export async function GET(): Promise<Response> {
  return emailStatusResponse(await currentUser());
}
