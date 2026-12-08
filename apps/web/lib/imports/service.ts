import { randomUUID } from "node:crypto";
import { uploadToken } from "./token";
import { isImportSource, type ImportedEventRemover, type ImportStore, type SiteImport } from "./types";

export interface ImportServiceDeps {
  store: ImportStore;
  remover: ImportedEventRemover;
  /** LOGBEAM_IMPORT_SECRET, shared with importd. */
  secret: string;
  /** Where importd listens, e.g. https://import.logbeam.io (LOGBEAM_IMPORT_URL). */
  uploadUrl: string;
  now?: () => Date;
  newId?: () => string;
  /** How long the browser has to start the upload. */
  tokenTtlMs?: number;
  /** A running import older than this is taken to be stuck (its process died) and may be undone. */
  stuckAfterMs?: number;
}

export interface UploadTicket {
  importId: string;
  url: string;
  token: string;
  expiresAt: Date;
}

export type StartResult = { ok: true; upload: UploadTicket } | { ok: false; error: "unknown_source" | "busy" };
export type UndoResult = { ok: true } | { ok: false; error: "not_found" | "still_running" };

export interface ImportService {
  start(siteId: string, source: unknown, userId: string | null): Promise<StartResult>;
  /** Recent imports, newest first, without uploads that never started and can no longer start. */
  list(siteId: string): Promise<SiteImport[]>;
  get(siteId: string, id: string): Promise<SiteImport | null>;
  undo(siteId: string, id: string): Promise<UndoResult>;
}

export const LIST_LIMIT = 20;
const HOUR = 60 * 60 * 1000;

export function createImportService(deps: ImportServiceDeps): ImportService {
  const now = deps.now ?? (() => new Date());
  const newId = deps.newId ?? (() => `imp_${randomUUID()}`);
  const ttl = deps.tokenTtlMs ?? HOUR;
  const stuckAfter = deps.stuckAfterMs ?? 6 * HOUR;
  const base = deps.uploadUrl.replace(/\/+$/, "");
  const stuckBefore = () => new Date(now().getTime() - stuckAfter);

  return {
    async start(siteId, source, userId) {
      if (!isImportSource(source)) return { ok: false, error: "unknown_source" };
      if (await deps.store.hasRunning(siteId, stuckBefore())) return { ok: false, error: "busy" };
      const job = await deps.store.create({ id: newId(), siteId, source, createdBy: userId });
      const expiresAt = new Date(now().getTime() + ttl);
      return {
        ok: true,
        upload: { importId: job.id, url: `${base}/v1/imports/${job.id}`, token: uploadToken(deps.secret, job.id, siteId, expiresAt), expiresAt },
      };
    },

    async list(siteId) {
      const expired = now().getTime() - ttl;
      const jobs = await deps.store.list(siteId, LIST_LIMIT);
      return jobs.filter((j) => j.status !== "awaiting_upload" || j.createdAt.getTime() > expired);
    },

    get: (siteId, id) => deps.store.get(siteId, id),

    async undo(siteId, id) {
      const job = await deps.store.get(siteId, id);
      if (!job || job.status === "undone") return { ok: false, error: "not_found" };
      const claimed = await deps.store.beginUndo(siteId, id, stuckBefore());
      if (!claimed) return { ok: false, error: job.status === "running" ? "still_running" : "not_found" };
      // If this throws the import stays "undoing" and undo can be pressed again; the delete is idempotent.
      await deps.remover.removeImport(siteId, id);
      await deps.store.finishUndo(siteId, id);
      return { ok: true };
    },
  };
}
