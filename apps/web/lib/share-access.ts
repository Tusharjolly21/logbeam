import { createHash, timingSafeEqual } from "node:crypto";
import type { ShareCard, ShareLink } from "@logbeam/sites";
import { MAX_SHARE_PASSWORD, MIN_SHARE_PASSWORD } from "./share-ui";

/**
 * Who may read a password-protected share link. The browser that typed the right password gets a cookie scoped to
 * the link's path, holding a digest of the token and the password's hash: it opens nothing else, and changing the
 * password or replacing the link invalidates it at once. The hash never leaves the server, so the cookie cannot be
 * made without the password.
 */
export const SHARE_UNLOCK_COOKIE = "lb_share_unlock";
export const SHARE_UNLOCK_DAYS = 30;

export function unlockValue(token: string, passwordHash: string): string {
  return createHash("sha256").update(`share-unlock|${token}|${passwordHash}`).digest("base64url");
}

/** Whether `cookie` opens this link: always when it has no password. */
export function isUnlocked(link: Pick<ShareLink, "token" | "passwordHash">, cookie: string | undefined): boolean {
  if (link.passwordHash === null) return true;
  if (!cookie) return false;
  const want = Buffer.from(unlockValue(link.token, link.passwordHash));
  const got = Buffer.from(cookie);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** A password the owner typed, checked: null when fine, else the message to show. */
export function sharePasswordError(password: string): string | null {
  if (password.length < MIN_SHARE_PASSWORD) return `Use at least ${MIN_SHARE_PASSWORD} characters.`;
  if (password.length > MAX_SHARE_PASSWORD) return `Keep it under ${MAX_SHARE_PASSWORD} characters.`;
  return null;
}


/** The breakdown panels the link shows, from the overview's selection, in page order. */
export function visiblePanels<P extends { panel: { id: string } }>(cards: readonly ShareCard[], selection: readonly P[]): P[] {
  const on = new Set<string>(cards);
  return selection.filter((s) => on.has(s.panel.id));
}
