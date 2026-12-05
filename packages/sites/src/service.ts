import { randomBytes, randomUUID } from "node:crypto";
import type { CollectionMode, Site, SiteStore } from "./types";
import { defaultOrigins, isMode, isTimeZone, normalizeDomain, parseOrigins } from "./validate";

export type SiteError = "invalid_domain" | "invalid_name" | "invalid_mode" | "invalid_origins" | "invalid_timezone" | "domain_taken" | "site_limit" | "not_found";
export type SiteResult<T> = { ok: true; value: T } | { ok: false; error: SiteError; detail?: string };

/** "lb_live_" + 24 random base62-ish chars. Public, but unguessable so keys can't be enumerated. */
export function newPublicKey(): string {
  return `lb_live_${randomBytes(18).toString("base64url")}`;
}

export function createSiteService(store: SiteStore) {
  return {
    async create(
      workspaceId: string,
      input: { domain: string; name?: string; mode?: string },
      opts: { maxSites: number },
    ): Promise<SiteResult<Site>> {
      const domain = normalizeDomain(input.domain);
      if (!domain) return { ok: false, error: "invalid_domain" };
      const name = (input.name ?? "").trim() || domain;
      if (name.length > 100) return { ok: false, error: "invalid_name" };
      const mode = input.mode ?? "private";
      if (!isMode(mode)) return { ok: false, error: "invalid_mode" };
      const site = { id: randomUUID(), workspaceId, domain, name, publicKey: newPublicKey(), mode, allowedOrigins: defaultOrigins(domain) };
      const r = await store.insert(site, opts.maxSites);
      if (r !== "created") return { ok: false, error: r };
      const saved = await store.get(workspaceId, site.id);
      return saved ? { ok: true, value: saved } : { ok: false, error: "not_found" };
    },

    list: (workspaceId: string) => store.listForWorkspace(workspaceId),
    get: (workspaceId: string, siteId: string) => store.get(workspaceId, siteId),

    async update(
      workspaceId: string,
      siteId: string,
      input: { name: string; mode: string; allowedOrigins: string; timezone?: string },
    ): Promise<SiteResult<true>> {
      const name = input.name.trim();
      if (!name || name.length > 100) return { ok: false, error: "invalid_name" };
      if (!isMode(input.mode)) return { ok: false, error: "invalid_mode" };
      const origins = parseOrigins(input.allowedOrigins);
      if (!origins.ok) return { ok: false, error: "invalid_origins", detail: origins.error };
      const timezone = input.timezone?.trim() || undefined;
      if (timezone !== undefined && !isTimeZone(timezone)) return { ok: false, error: "invalid_timezone" };
      const ok = await store.updateSettings(workspaceId, siteId, { name, mode: input.mode as CollectionMode, allowedOrigins: origins.value, timezone });
      return ok ? { ok: true, value: true } : { ok: false, error: "not_found" };
    },

    remove: (workspaceId: string, siteId: string) => store.delete(workspaceId, siteId),

    /** Shape the collector's getSite dependency expects. */
    async forCollector(publicKey: string): Promise<{ id: string; mode: CollectionMode; allowedOrigins: string[] } | null> {
      const s = await store.getByPublicKey(publicKey);
      return s ? { id: s.id, mode: s.mode, allowedOrigins: s.allowedOrigins } : null;
    },
  };
}

export type SiteService = ReturnType<typeof createSiteService>;
