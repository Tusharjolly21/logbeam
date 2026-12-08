import type { ImportStore, NewImport, SiteImport } from "./types";

/** Process-local store for tests and demo mode. */
export class MemoryImportStore implements ImportStore {
  private readonly jobs: SiteImport[] = [];

  constructor(private readonly now: () => Date = () => new Date()) {}

  /** Test helper: what importd would have written. */
  put(job: SiteImport): void {
    const i = this.jobs.findIndex((j) => j.id === job.id);
    if (i >= 0) this.jobs[i] = { ...job };
    else this.jobs.push({ ...job });
  }

  async create(input: NewImport): Promise<SiteImport> {
    const job: SiteImport = {
      ...input,
      status: "awaiting_upload",
      fileName: "",
      createdAt: this.now(),
      startedAt: null,
      finishedAt: null,
      rowsRead: 0,
      rowsImported: 0,
      rowsSkipped: 0,
      rowsOverlap: 0,
      cutoff: null,
      firstTs: null,
      lastTs: null,
      error: null,
    };
    this.jobs.push(job);
    return { ...job };
  }

  async list(siteId: string, limit: number): Promise<SiteImport[]> {
    return this.jobs
      .filter((j) => j.siteId === siteId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((j) => ({ ...j }));
  }

  async get(siteId: string, id: string): Promise<SiteImport | null> {
    const j = this.find(siteId, id);
    return j ? { ...j } : null;
  }

  async hasRunning(siteId: string, startedAfter: Date): Promise<boolean> {
    return this.jobs.some((j) => j.siteId === siteId && j.status === "running" && (j.startedAt?.getTime() ?? 0) > startedAfter.getTime());
  }

  async beginUndo(siteId: string, id: string, stuckBefore: Date): Promise<SiteImport | null> {
    const j = this.find(siteId, id);
    if (!j || j.status === "undone") return null;
    if (j.status === "running" && (j.startedAt?.getTime() ?? 0) >= stuckBefore.getTime()) return null;
    j.status = "undoing";
    return { ...j };
  }

  async finishUndo(siteId: string, id: string): Promise<void> {
    const j = this.find(siteId, id);
    if (j?.status === "undoing") {
      j.status = "undone";
      j.finishedAt = this.now();
    }
  }

  private find(siteId: string, id: string): SiteImport | undefined {
    return this.jobs.find((j) => j.siteId === siteId && j.id === id);
  }
}
