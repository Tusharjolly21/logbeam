import type { AdminTraffic, DayTraffic, SiteTraffic } from "./traffic";

const DAY = 86_400_000;

/** A steady number from a string, so the same site always gets the same made-up traffic. */
function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/**
 * Made-up traffic for the sites the admin area knows, for the demo and local runs without ClickHouse. About one site
 * in four has nothing, so the "no events yet" list has rows too.
 */
export class DemoAdminTraffic implements AdminTraffic {
  constructor(private readonly siteIds: readonly string[]) {}

  private perDay(id: string): number {
    const r = seed(id);
    return r < 0.25 ? 0 : Math.round(40 + Math.pow(r, 6) * 9000);
  }

  async bySite(from: Date, to: Date): Promise<SiteTraffic[]> {
    const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY));
    return this.siteIds
      .map((siteId) => {
        const daily = this.perDay(siteId);
        const quiet = seed(`${siteId}:quiet`) < 0.15;
        return {
          siteId,
          events: daily * days,
          visitors: Math.round((daily * days) / 3.4),
          lastEventAt: daily ? new Date(Math.min(Date.now(), to.getTime()) - (quiet ? 3 * DAY : 4 * 60_000)) : null,
        };
      })
      .filter((s) => s.events > 0);
  }

  async byDay(from: Date, to: Date): Promise<DayTraffic[]> {
    const total = this.siteIds.reduce((n, id) => n + this.perDay(id), 0);
    const out: DayTraffic[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += DAY) {
      const d = new Date(t);
      const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
      const growth = 0.55 + 0.45 * ((t - from.getTime()) / (to.getTime() - from.getTime()));
      const wobble = 0.85 + 0.3 * seed(d.toISOString().slice(0, 10));
      out.push({ day: d.toISOString().slice(0, 10), events: Math.round(total * growth * wobble * (weekend ? 0.7 : 1)) });
    }
    return out;
  }
}
