import type { Site, SiteDirectory, SiteStore } from "./types";

export function createMemorySiteStore(now: () => Date = () => new Date()): SiteStore & SiteDirectory {
  const sites: Site[] = [];
  const copy = (s: Site): Site => ({ ...s, allowedOrigins: [...s.allowedOrigins] });
  const find = (ws: string, id: string) => sites.find((s) => s.workspaceId === ws && s.id === id);
  return {
    async insert(site, maxSites) {
      const mine = sites.filter((s) => s.workspaceId === site.workspaceId);
      if (mine.some((s) => s.domain.toLowerCase() === site.domain.toLowerCase())) return "domain_taken";
      if (mine.length >= maxSites) return "site_limit";
      sites.push({ ...site, allowedOrigins: [...site.allowedOrigins], createdAt: now() });
      return "created";
    },
    async listForWorkspace(ws) {
      return sites.filter((s) => s.workspaceId === ws).map(copy);
    },
    async get(ws, id) {
      const s = find(ws, id);
      return s ? copy(s) : null;
    },
    async getByPublicKey(key) {
      const s = sites.find((x) => x.publicKey === key);
      return s ? copy(s) : null;
    },
    async getById(id) {
      const s = sites.find((x) => x.id === id);
      return s ? copy(s) : null;
    },
    async getWorkspaceIdForSite(id) {
      return sites.find((s) => s.id === id)?.workspaceId ?? null;
    },
    async listSiteIds(ws) {
      return sites.filter((s) => s.workspaceId === ws).map((s) => s.id);
    },
    async listAllSites() {
      return sites.map((s) => ({ id: s.id, workspaceId: s.workspaceId }));
    },
    async updateSettings(ws, id, patch) {
      const s = find(ws, id);
      if (!s) return false;
      Object.assign(s, { ...patch, timezone: patch.timezone ?? s.timezone, allowedOrigins: [...patch.allowedOrigins] });
      return true;
    },
    async setTimeZone(ws, id, timezone) {
      const s = find(ws, id);
      if (!s) return false;
      s.timezone = timezone;
      return true;
    },
    async delete(ws, id) {
      const i = sites.findIndex((s) => s.workspaceId === ws && s.id === id);
      if (i < 0) return false;
      sites.splice(i, 1);
      return true;
    },
  };
}
