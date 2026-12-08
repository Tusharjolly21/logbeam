import { randomUUID } from "node:crypto";
import { MAX_SEGMENTS_PER_SITE, type NewSegment, type SaveSegmentResult, type Segment, type SegmentStore } from "./types";

const copy = (s: Segment): Segment => ({
  ...s,
  filters: s.filters.map((f) => ({ ...f })),
});

/** Process-local store for tests and demo mode. Segments are lost on restart. */
export class MemorySegmentStore implements SegmentStore {
  private readonly segments: Segment[] = [];
  constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string): Promise<Segment[]> {
    return this.segments
      .filter((s) => s.siteId === siteId)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || (a.id < b.id ? -1 : 1))
      .map(copy);
  }

  async add(siteId: string, input: NewSegment): Promise<SaveSegmentResult> {
    const mine = this.segments.filter((s) => s.siteId === siteId);
    if (mine.some((s) => s.name.toLowerCase() === input.name.toLowerCase())) return { ok: false, error: "name_taken" };
    if (mine.length >= MAX_SEGMENTS_PER_SITE) return { ok: false, error: "limit" };
    const segment: Segment = {
      id: this.newId(),
      siteId,
      name: input.name,
      filters: input.filters.map((f) => ({ ...f })),
      createdAt: this.now(),
    };
    this.segments.push(segment);
    return { ok: true, segment: copy(segment) };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const i = this.segments.findIndex((s) => s.siteId === siteId && s.id === id);
    if (i < 0) return false;
    this.segments.splice(i, 1);
    return true;
  }
}
