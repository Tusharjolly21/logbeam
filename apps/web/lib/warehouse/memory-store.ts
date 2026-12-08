import type { WarehouseExport, WarehouseStore } from "./types";

export function createMemoryWarehouseStore(): WarehouseStore & { rows: Map<string, WarehouseExport> } {
  const rows = new Map<string, WarehouseExport>();
  return {
    rows,
    async get(siteId) {
      return rows.get(siteId) ?? null;
    },
    async listAll() {
      return [...rows.values()].sort((a, b) => (a.siteId < b.siteId ? -1 : 1));
    },
    async save(siteId, d, secretSealed) {
      const had = rows.get(siteId);
      const same = had && had.provider === d.provider && had.location === d.location && had.bucket === d.bucket && had.prefix === d.prefix && had.format === d.format;
      const row: WarehouseExport = { ...d, siteId, secretSealed, createdAt: had?.createdAt ?? new Date(), lastExportedDay: same ? had.lastExportedDay : null, lastRunAt: had?.lastRunAt ?? null, lastError: null };
      rows.set(siteId, row);
      return row;
    },
    async markExported(siteId, day, at) {
      const r = rows.get(siteId);
      if (r && (!r.lastExportedDay || day > r.lastExportedDay)) Object.assign(r, { lastExportedDay: day });
      if (r) Object.assign(r, { lastRunAt: at, lastError: null });
    },
    async markFailed(siteId, error, at) {
      const r = rows.get(siteId);
      if (r) Object.assign(r, { lastRunAt: at, lastError: error });
    },
    async remove(siteId) {
      return rows.delete(siteId);
    },
  };
}
