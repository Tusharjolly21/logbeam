import { MAX_ALERTS_PER_SITE, type AlertStore, type TrafficAlert } from "./types";

/** In-memory AlertStore for tests and demo mode. */
export function createMemoryAlertStore(max = MAX_ALERTS_PER_SITE, now: () => Date = () => new Date()): AlertStore {
  const alerts: TrafficAlert[] = [];
  const copy = (a: TrafficAlert): TrafficAlert => ({ ...a });
  return {
    async list(siteId) {
      return alerts.filter((a) => a.siteId === siteId).map(copy);
    },
    async listAll() {
      return alerts.map(copy);
    },
    async add(siteId, input) {
      if (alerts.filter((a) => a.siteId === siteId).length >= max) return { ok: false, error: "limit" };
      const alert: TrafficAlert = { id: crypto.randomUUID(), siteId, ...input, createdAt: now(), lastFiredAt: null };
      alerts.push(alert);
      return { ok: true, alert: copy(alert) };
    },
    async markFired(id, at, previous) {
      const a = alerts.find((x) => x.id === id);
      if (!a || (a.lastFiredAt?.getTime() ?? null) !== (previous?.getTime() ?? null)) return false;
      a.lastFiredAt = at;
      return true;
    },
    async remove(siteId, id) {
      const i = alerts.findIndex((a) => a.id === id && a.siteId === siteId);
      if (i < 0) return false;
      alerts.splice(i, 1);
      return true;
    },
  };
}
