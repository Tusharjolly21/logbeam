"use server";

import { verifyPassword } from "@logbeam/auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/auth-core";
import { SHARE_UNLOCK_COOKIE, SHARE_UNLOCK_DAYS, unlockValue } from "@/lib/share-access";
import { shareLinks, shareUnlockLimiters } from "@/lib/share-links";

export interface UnlockState {
  error?: string;
  /** Bumped on each wrong password, so the field can shake. */
  attempt?: number;
}

const WRONG = "That password is not right.";

/**
 * Opens a password-protected share link in this browser. Wrong guesses are limited per address and per link, so
 * a link cannot be brute-forced; the cookie only covers this link's pages.
 */
export async function unlockShare(prev: UnlockState, form: FormData): Promise<UnlockState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const opened = await shareLinks().open(token);
  if (!opened) return { error: "This link no longer works." };
  const { link } = opened;
  if (link.passwordHash === null) redirect(`/share/${token}`);
  const limits = shareUnlockLimiters();
  const checks = [
    { limiter: limits.ip, key: clientIp(await headers()) },
    { limiter: limits.link, key: token },
  ];
  for (const c of checks) if (!(await c.limiter.allow(c.key))) return { error: "Too many tries. Wait a few minutes and try again.", attempt: (prev.attempt ?? 0) + 1 };
  if (!password || password.length > 200 || !(await verifyPassword(password, link.passwordHash))) {
    for (const c of checks) await c.limiter.fail(c.key);
    return { error: WRONG, attempt: (prev.attempt ?? 0) + 1 };
  }
  (await cookies()).set(SHARE_UNLOCK_COOKIE, unlockValue(token, link.passwordHash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/share/${token}`,
    maxAge: SHARE_UNLOCK_DAYS * 86_400,
  });
  redirect(`/share/${token}`);
}
