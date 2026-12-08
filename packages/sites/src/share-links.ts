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

/** The parts of the overview a share link can show, in page order. */
export const SHARE_CARDS = ["chart", "pages", "sources", "devices", "countries", "events", "active_times"] as const;
export type ShareCard = (typeof SHARE_CARDS)[number];
export const isShareCard = (v: unknown): v is ShareCard => typeof v === "string" && (SHARE_CARDS as readonly string[]).includes(v);

/** What the owner chose to show and how: cards on the page, an optional password, and whether other sites may embed it. */
export interface ShareOptions {
  /** Never empty, in SHARE_CARDS order. */
  cards: ShareCard[];
  /** A password hash (scrypt, made by the app); null when the link opens without one. */
  passwordHash: string | null;
  /** Other websites may show the page in a frame. Never together with a password (a framed page cannot keep the unlock). */
  embed: boolean;
}

export const DEFAULT_SHARE_OPTIONS: ShareOptions = { cards: [...SHARE_CARDS], passwordHash: null, embed: false };

export interface ShareLink extends ShareOptions {
  token: string;
  createdAt: Date;
}

/** Cards as stored: known ones only, no repeats, in page order. Null when none is left. */
export function normalizeCards(cards: readonly unknown[]): ShareCard[] | null {
  const set = new Set(cards.filter(isShareCard));
  const out = SHARE_CARDS.filter((c) => set.has(c));
  return out.length > 0 ? out : null;
}

/** Persistence port: at most one link per site. */
export interface ShareLinkStore {
  get(siteId: string): Promise<ShareLink | null>;
  /** Makes `token` the site's link, replacing any earlier one. Its options stay. */
  set(siteId: string, token: string): Promise<ShareLink>;
  /** Makes `token` the site's link only if it has none. Returns the link that is in place either way. */
  setIfNone(siteId: string, token: string): Promise<ShareLink>;
  remove(siteId: string): Promise<boolean>;
  /** Saves the options of the site's link; null when it has none. */
  setOptions(siteId: string, options: ShareOptions): Promise<ShareLink | null>;
  find(token: string): Promise<{ siteId: string; link: ShareLink } | null>;
}

/** A change to a link's options. Leave a field out to keep it; `passwordHash: null` removes the password. */
export interface ShareOptionsPatch {
  cards?: readonly unknown[];
  passwordHash?: string | null;
  embed?: boolean;
}

export type ShareError = "not_found" | "no_cards";
export type ShareResult<T> = { ok: true; value: T } | { ok: false; error: ShareError };

export function createShareLinkService(sites: Pick<SiteStore, "get" | "getById">, links: ShareLinkStore, token: () => string = newShareToken) {
  const owned = async (workspaceId: string, siteId: string) => (await sites.get(workspaceId, siteId)) !== null;
  /** The site and link behind a token from a URL, or null. Junk tokens never reach the store. */
  const open = async (shareToken: string): Promise<{ site: Site; link: ShareLink } | null> => {
    if (!looksLikeShareToken(shareToken)) return null;
    const found = await links.find(shareToken);
    const site = found ? await sites.getById(found.siteId) : null;
    return site && found ? { site, link: found.link } : null;
  };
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

    /**
     * Changes what the link shows. At least one card must stay. Setting a password turns embedding off, and
     * embedding cannot be turned on while there is one.
     */
    async configure(workspaceId: string, siteId: string, patch: ShareOptionsPatch): Promise<ShareResult<ShareLink>> {
      if (!(await owned(workspaceId, siteId))) return { ok: false, error: "not_found" };
      const current = await links.get(siteId);
      if (!current) return { ok: false, error: "not_found" };
      const cards = patch.cards === undefined ? current.cards : normalizeCards(patch.cards);
      if (!cards) return { ok: false, error: "no_cards" };
      const passwordHash = patch.passwordHash === undefined ? current.passwordHash : patch.passwordHash;
      const embed = passwordHash === null && (patch.embed ?? current.embed);
      const saved = await links.setOptions(siteId, { cards, passwordHash, embed });
      return saved ? { ok: true, value: saved } : { ok: false, error: "not_found" };
    },

    open,

    /** The site behind a token from a URL, or null. */
    resolve: async (shareToken: string): Promise<Site | null> => (await open(shareToken))?.site ?? null,
  };
}

export type ShareLinkService = ReturnType<typeof createShareLinkService>;

/** For tests and demo mode. A deleted site's link stops working because `resolve` reads the site. */
export function createMemoryShareLinkStore(now: () => Date = () => new Date()): ShareLinkStore {
  const bySite = new Map<string, ShareLink>();
  const copy = (l: ShareLink): ShareLink => ({ ...l, cards: [...l.cards] });
  const put = (siteId: string, token: string): ShareLink => {
    const before = bySite.get(siteId);
    const l: ShareLink = { ...(before ?? DEFAULT_SHARE_OPTIONS), cards: [...(before?.cards ?? DEFAULT_SHARE_OPTIONS.cards)], token, createdAt: now() };
    bySite.set(siteId, l);
    return copy(l);
  };
  return {
    async get(siteId) {
      const l = bySite.get(siteId);
      return l ? copy(l) : null;
    },
    set: async (siteId, token) => put(siteId, token),
    async setIfNone(siteId, token) {
      const existing = bySite.get(siteId);
      return existing ? copy(existing) : put(siteId, token);
    },
    async remove(siteId) {
      return bySite.delete(siteId);
    },
    async setOptions(siteId, options) {
      const l = bySite.get(siteId);
      if (!l) return null;
      Object.assign(l, { cards: [...options.cards], passwordHash: options.passwordHash, embed: options.embed });
      return copy(l);
    },
    async find(token) {
      for (const [siteId, l] of bySite) if (l.token === token) return { siteId, link: copy(l) };
      return null;
    },
  };
}
