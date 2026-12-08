import type { SecretBox } from "@logbeam/sites";
import { MAX_CATCHUP_DAYS, MAX_FILES_PER_RUN, type WarehouseExport, type WarehouseStore } from "./types";
import { cleanError, type FileWriter } from "./writer";

export interface WarehouseRun {
  exports: number;
  files: number;
  failed: number;
}

export interface WarehouseEngineDeps {
  store: Pick<WarehouseStore, "listAll" | "markExported" | "markFailed">;
  writer: FileWriter;
  box: SecretBox;
  now?: () => Date;
  maxFiles?: number;
}

const DAY = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const msOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The finished UTC days an export still owes, oldest first: after its last day, at most MAX_CATCHUP_DAYS back. */
export function daysDue(e: Pick<WarehouseExport, "lastExportedDay">, now: Date): string[] {
  const yesterday = msOf(dayOf(now.getTime())) - DAY;
  const floor = yesterday - (MAX_CATCHUP_DAYS - 1) * DAY;
  const from = Math.max(e.lastExportedDay ? msOf(e.lastExportedDay) + DAY : yesterday, floor);
  const out: string[] = [];
  for (let t = from; t <= yesterday; t += DAY) out.push(dayOf(t));
  return out;
}

/**
 * The hourly run behind /api/cron/warehouse-export: writes every day each export owes, oldest first. A
 * failure stops that export for this run with its reason saved; the next run (an hour later) starts again from the same day.
 * Writing a day again replaces its file, so an overlapping run does no harm.
 */
export function createWarehouseEngine({ store, writer, box, now = () => new Date(), maxFiles = MAX_FILES_PER_RUN }: WarehouseEngineDeps) {
  return {
    async run(): Promise<WarehouseRun> {
      const at = now();
      const run: WarehouseRun = { exports: 0, files: 0, failed: 0 };
      for (const e of await store.listAll()) {
        const due = daysDue(e, at);
        if (due.length === 0) continue;
        run.exports++;
        const secret = box.open(e.secretSealed);
        if (secret === null) {
          await store.markFailed(e.siteId, "The saved secret key cannot be opened (LOGBEAM_SECRETS_KEY changed). Save the export again.", at);
          run.failed++;
          continue;
        }
        for (const day of due) {
          if (run.files >= maxFiles) return run;
          try {
            await writer.writeDay(e, secret, e.siteId, day);
            await store.markExported(e.siteId, day, at);
            run.files++;
          } catch (err) {
            await store.markFailed(e.siteId, `${day}: ${cleanError(err, secret, e.accessKeyId)}`, at);
            run.failed++;
            break;
          }
        }
      }
      return run;
    },
  };
}
