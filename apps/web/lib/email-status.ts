import type { User } from "@logbeam/auth";

/** Polled by the "Check your inbox" page so it moves on by itself once the address is confirmed anywhere. */
export const EMAIL_STATUS_PATH = "/api/auth/email-status";

/** What the waiting page needs to know about its own session. Nothing about any other account or device. */
export type EmailStatus = "confirmed" | "waiting" | "signed-out";

export function emailStatusOf(user: Pick<User, "emailVerifiedAt"> | null): EmailStatus {
  if (!user) return "signed-out";
  return user.emailVerifiedAt ? "confirmed" : "waiting";
}

/**
 * The route's answer. 401 without a session so nothing is told to a stranger; never cached, because the
 * same URL changes its answer the moment the link is opened on another device.
 */
export function emailStatusResponse(user: Pick<User, "emailVerifiedAt"> | null): Response {
  const status = emailStatusOf(user);
  return Response.json({ status }, { status: status === "signed-out" ? 401 : 200, headers: { "cache-control": "no-store, private" } });
}

/** Reads a route answer back. Anything unexpected (a proxy page, a 500) is null, so the watcher just tries again. */
export async function parseEmailStatus(res: Pick<Response, "json">): Promise<EmailStatus | null> {
  try {
    const body = (await res.json()) as { status?: unknown };
    return body.status === "confirmed" || body.status === "waiting" || body.status === "signed-out" ? body.status : null;
  } catch {
    return null;
  }
}
