import { randomBytes } from "node:crypto";
import type { Site, SiteStore } from "./types";

/**
 * A share link lets anyone who has it read a site's overview, without an account. It is a bearer
 * secret: 192 random bits in the URL, behind a fixed prefix that secret scanners can recognize. Turning the link off, or replacing it, stops the old one.
 */
export const SHARE_TOKEN_PREFIX = "lb_share_";
const TOKEN_RE = /^lb_share_[A-Za-z0-9_-]{32}$/;

export const newShareToken = (): string => SHARE_TOKEN_PREFIX + randomBytes(24).toString("base64url");
export const looksLikeShareToken = (value: string): boolean => TOKEN_RE.test(value);

export interface ShareLink {
  token: string;
  createdAt: Date;
}

/** Persistence port: at most one link per site. */
export interface ShareLinkStore {
  get(siteId: string): Promise<ShareLink | null>;
  /** Makes `token` the site's link, replacing any earlier one. */
  set(siteId: string, token: string): Promise<ShareLink>;
  /** Makes `token` the site's link only if it has none. Returns the link that is in place either way. */
  setIfNone(siteId: string, token: string): Promise<ShareLink>;
  remove(siteId: string): Promise<boolean>;
  getSiteId(token: string): Promise<string | null>;
}

export type ShareError = "not_found";
export type ShareResult<T> = { ok: true; value: T } | { ok: false; error: ShareError };

export function createShareLinkService(sites: Pick<SiteStore, "get" | "getById">, links: ShareLinkStore, token: () => string = newShareToken) {
  const owned = async (workspaceId: string, siteId: string) => (await sites.get(workspaceId, siteId)) !== null;
  return {
    status: async (workspaceId: string, siteId: string): Promise<ShareResult<ShareLink | null>> =>
      (await owned(workspaceId, siteId)) ? { ok: true, value: await links.get(siteId) } : { ok: false, error: "not_found" },

    /** Turns the link on. Calling it again keeps the same link, so a double click does not break one already shared. */
    async enable(workspaceId: string, siteId: string): Promise<ShareResult<ShareLink>> {
      if (!(await owned(workspaceId, siteId))) return { ok: false, error: "not_found" };
      return { ok: true, value: await links.setIfNone(siteId, token()) };
    },

    /** A new link; the old one stops working. */
    async regenerate(workspaceId: string, siteId: string): Promise<ShareResult<ShareLink>> {
      if (!(await owned(workspaceId, siteId))) return { ok: false, error: "not_found" };
      return { ok: true, value: await links.set(siteId, token()) };
    },

    async disable(workspaceId: string, siteId: string): Promise<ShareResult<true>> {
      if (!(await owned(workspaceId, siteId))) return { ok: false, error: "not_found" };
      await links.remove(siteId);
      return { ok: true, value: true };
    },

    /** The site behind a link from a URL, or null. Junk tokens never reach the store. */
    async resolve(shareToken: string): Promise<Site | null> {
      if (!looksLikeShareToken(shareToken)) return null;
      const siteId = await links.getSiteId(shareToken);
      return siteId ? sites.getById(siteId) : null;
    },
  };
}

export type ShareLinkService = ReturnType<typeof createShareLinkService>;

/** For tests and demo mode. A deleted site's link stops working because `resolve` reads the site. */
export function createMemoryShareLinkStore(now: () => Date = () => new Date()): ShareLinkStore {
  const bySite = new Map<string, ShareLink>();
  const put = (siteId: string, token: string): ShareLink => {
    const l = { token, createdAt: now() };
    bySite.set(siteId, l);
    return { ...l };
  };
  return {
    async get(siteId) {
      const l = bySite.get(siteId);
      return l ? { ...l } : null;
    },
    set: async (siteId, token) => put(siteId, token),
    async setIfNone(siteId, token) {
      const existing = bySite.get(siteId);
      return existing ? { ...existing } : put(siteId, token);
    },
    async remove(siteId) {
      return bySite.delete(siteId);
    },
    async getSiteId(token) {
      for (const [siteId, l] of bySite) if (l.token === token) return siteId;
      return null;
    },
  };
}
