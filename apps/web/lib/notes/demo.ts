import type { NoteStore } from "./types";

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Notes a demo site starts with, placed relative to today so they fall inside the usual ranges. */
export function demoNotes(now: Date): { day: string; text: string }[] {
  return [
    { day: isoDay(now.getTime() - 21 * DAY), text: "Launched on Product Hunt" },
    { day: isoDay(now.getTime() - 9 * DAY), text: "New pricing page went live" },
    { day: isoDay(now.getTime() - 9 * DAY), text: "Sent the December newsletter" },
  ];
}

/** Seeds the demo notes into a site the first time its notes are listed in this process. Demo mode only. */
export function withDemoNotes(store: NoteStore, now: () => Date = () => new Date()): NoteStore {
  const seeded = new Set<string>();
  return {
    async list(siteId, fromDay, toDay) {
      if (!seeded.has(siteId)) {
        seeded.add(siteId);
        for (const n of demoNotes(now())) await store.add(siteId, n);
      }
      return store.list(siteId, fromDay, toDay);
    },
    add: (siteId, input) => store.add(siteId, input),
    delete: (siteId, id) => store.delete(siteId, id),
  };
}
