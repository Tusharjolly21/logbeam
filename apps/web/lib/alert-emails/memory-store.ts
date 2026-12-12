import type { AlertRecipient, AlertRecipientStore } from "./types";

/** In-memory AlertRecipientStore for tests and demo mode. */
export function createMemoryAlertRecipientStore(): AlertRecipientStore {
  const rows = new Map<string, AlertRecipient>();
  const copy = (r: AlertRecipient | undefined) => (r ? { ...r } : null);
  const find = (pred: (r: AlertRecipient) => boolean) => copy([...rows.values()].find(pred));
  return {
    async list(siteId) {
      return [...rows.values()].filter((r) => r.siteId === siteId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((r) => ({ ...r }));
    },
    async add(r, max) {
      const site = [...rows.values()].filter((x) => x.siteId === r.siteId);
      if (site.some((x) => x.email === r.email)) return "exists";
      if (site.length >= max) return "limit";
      rows.set(r.id, { ...r, confirmedAt: null, stoppedAt: null, createdAt: r.confirmSentAt });
      return "added";
    },
    async renewConfirm(siteId, id, tokenHash, at) {
      const r = rows.get(id);
      if (!r || r.siteId !== siteId || r.confirmedAt || r.stoppedAt) return null;
      Object.assign(r, { confirmTokenHash: tokenHash, confirmSentAt: at });
      return { ...r };
    },
    findByConfirmHash: async (hash) => find((r) => r.confirmTokenHash === hash),
    findByStopToken: async (token) => find((r) => r.stopToken === token),
    async confirm(id, at) {
      const r = rows.get(id);
      if (!r || r.confirmedAt || r.stoppedAt) return null;
      r.confirmedAt = at;
      return { ...r };
    },
    async stop(id, at) {
      const r = rows.get(id);
      if (!r || r.stoppedAt) return null;
      r.stoppedAt = at;
      return { ...r };
    },
    async remove(siteId, id) {
      const r = rows.get(id);
      return !!r && r.siteId === siteId && rows.delete(id);
    },
  };
}
