import type { AnalyticsReader, Authenticator, Period, Principal, SiteCatalog } from "./ports";

export const PRINCIPAL: Principal = { tokenId: "tok1", workspaceId: "ws1", siteIds: ["s1", "s2"], scopes: ["analytics:read"] };
export const SECRET = "lb_at_good";

export function fakeAuth(principal: Principal | null = PRINCIPAL): Authenticator {
  return { verify: async (t) => (t === SECRET ? principal : null) };
}

export const fakeSites: SiteCatalog = {
  listForWorkspace: async (ws) =>
    ws === "ws1"
      ? [
          { id: "s1", name: "Marketing", domain: "example.com" },
          { id: "s2", name: "Docs", domain: "docs.example.com" },
          { id: "s3", name: "Secret", domain: "internal.example.com" },
        ]
      : [],
};

const P = { start: "2026-11-28T00:00:00.000Z", end: "2026-12-05T00:00:00.000Z", interval: "day" as const };

export function fakeReader(calls: { method: string; siteId: string; period: Period; limit?: number }[] = []): AnalyticsReader {
  return {
    async overview(siteId, period) {
      calls.push({ method: "overview", siteId, period });
      return { period: P, current: { visitors: 150, pageviews: 400 }, previous: { visitors: 100, pageviews: 0 }, series: [{ t: P.start, visitors: 150, pageviews: 400 }] };
    },
    async topPages(siteId, period, limit) {
      calls.push({ method: "topPages", siteId, period, limit });
      return { period: P, rows: [{ key: "/", visitors: 3, pageviews: 5 }, { key: "/pricing", visitors: 1, pageviews: 1 }] };
    },
    async topSources(siteId, period, limit) {
      calls.push({ method: "topSources", siteId, period, limit });
      return { period: P, rows: [{ key: "google.com", visitors: 62, pageviews: 90 }, { key: "", visitors: 25, pageviews: 30 }, { key: "news.ycombinator.com", visitors: 13, pageviews: 13 }] };
    },
  };
}
