"use server";

import { verifyPassword } from "@logbeam/auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { rateLimitClient } from "@/lib/auth-core";
import { SHARE_UNLOCK_COOKIE, SHARE_UNLOCK_DAYS, unlockValue } from "@/lib/share-access";
import { shareLinks, shareUnlockLimiters } from "@/lib/share-links";

export interface UnlockState {
  error?: string;
  /** Bumped on each wrong password, so the field can shake. */
  attempt?: number;
}

const WRONG = "That password is not right.";

/**
 * Opens a password-protected share link in this browser. Guesses are limited per client (its /64 for IPv6) and per
 * link, so a link cannot be brute-forced; the cookie only covers this link's pages. Each guess is counted before the
 * password is checked, in one atomic step, so a burst of simultaneous guesses gets no more than the limit. A right
 * password clears the client's count.
 */
export async function unlockShare(prev: UnlockState, form: FormData): Promise<UnlockState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const opened = await shareLinks().open(token);
  if (!opened) return { error: "This link no longer works." };
  const { link } = opened;
  if (link.passwordHash === null) redirect(`/share/${token}`);
  const limits = shareUnlockLimiters();
  const client = rateLimitClient(await headers());
  const tooMany = { error: "Too many tries. Wait a few minutes and try again.", attempt: (prev.attempt ?? 0) + 1 };
  if (client !== null && !(await limits.ip.take(client))) return tooMany;
  if (!(await limits.link.take(token))) return tooMany;
  if (!password || password.length > 200 || !(await verifyPassword(password, link.passwordHash))) return { error: WRONG, attempt: (prev.attempt ?? 0) + 1 };
  if (client !== null) await limits.ip.reset(client);
  (await cookies()).set(SHARE_UNLOCK_COOKIE, unlockValue(token, link.passwordHash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/share/${token}`,
    maxAge: SHARE_UNLOCK_DAYS * 86_400,
  });
  redirect(`/share/${token}`);
}
