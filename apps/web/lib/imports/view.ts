import { importsDays, type ImportSource, type ImportStatus, type SiteImport } from "./types";

export const SOURCE_LABEL: Record<ImportSource, string> = { umami: "Umami", posthog: "PostHog", plausible: "Plausible" };

export type Tone = "neutral" | "accent" | "good" | "warning" | "critical";

const STATUS: Record<ImportStatus, { label: string; tone: Tone }> = {
  awaiting_upload: { label: "Waiting for the file", tone: "neutral" },
  running: { label: "Importing", tone: "accent" },
  done: { label: "Imported", tone: "good" },
  failed: { label: "Failed", tone: "critical" },
  undoing: { label: "Removing", tone: "warning" },
  undone: { label: "Removed", tone: "neutral" },
};

export const statusOf = (s: ImportStatus) => STATUS[s];

const full = new Intl.NumberFormat("en");
const n = (v: number) => full.format(v);
const plural = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;

function day(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone }).format(d);
}

/** What one stored unit of an import is called: an event, or a day of totals. */
export function importedUnits(job: Pick<SiteImport, "source" | "rowsImported">): string {
  return importsDays(job.source) ? plural(job.rowsImported, "day", "days") : plural(job.rowsImported, "event", "events");
}

/** The lines under an import in the list, in plain words. */
export function importSummary(job: SiteImport, timeZone = "UTC"): string[] {
  if (job.status === "awaiting_upload") return ["The upload has not started yet."];
  if (importsDays(job.source)) return dailySummary(job);
  const lines: string[] = [];
  if (job.status === "failed" && job.rowsImported === 0 && job.error) return [job.error];
  if (job.status === "undone") return [`Its ${plural(job.rowsImported, "event was", "events were")} removed.`];
  const verb = job.status === "running" ? "imported so far" : job.status === "undoing" ? "being removed" : "imported";
  let main = `${plural(job.rowsImported, "event", "events")} ${verb}`;
  if (job.firstTs && job.lastTs && job.rowsImported > 0) main += `, ${day(job.firstTs, timeZone)} to ${day(job.lastTs, timeZone)}`;
  lines.push(`${main}.`);
  if (job.rowsOverlap > 0 && job.cutoff) {
    lines.push(`${plural(job.rowsOverlap, "event", "events")} from ${day(job.cutoff, timeZone)} on left out, because LogBeam already has that period.`);
  }
  if (job.rowsSkipped > 0) lines.push(`${plural(job.rowsSkipped, "row", "rows")} skipped: they have no match in LogBeam, such as performance or autocapture events.`);
  if (job.status === "failed" && job.error) lines.push(job.error);
  return lines;
}

/**
 * Imports of daily totals count days. Their first and last day are calendar days stored at midnight UTC, so
 * they are shown in UTC whatever the site's time zone.
 */
function dailySummary(job: SiteImport): string[] {
  if (job.status === "failed" && job.rowsImported === 0 && job.error) return [job.error];
  if (job.status === "undone") return [`Its ${plural(job.rowsImported, "day was", "days were")} removed.`];
  const verb = job.status === "running" ? "imported so far" : job.status === "undoing" ? "being removed" : "imported";
  let main = `${plural(job.rowsImported, "day", "days")} of totals ${verb}`;
  if (job.firstTs && job.lastTs && job.rowsImported > 0) main += `, ${day(job.firstTs, "UTC")} to ${day(job.lastTs, "UTC")}`;
  const lines = [`${main}.`];
  if (job.rowsOverlap > 0) lines.push(`${plural(job.rowsOverlap, "day", "days")} left out, because LogBeam already has data for ${job.rowsOverlap === 1 ? "it" : "them"}.`);
  if (job.rowsSkipped > 0) lines.push(`${plural(job.rowsSkipped, "line", "lines")} of the export could not be read and ${job.rowsSkipped === 1 ? "was" : "were"} skipped.`);
  if (job.status === "done" && job.rowsImported === 0 && job.rowsOverlap === 0) lines[0] = "The export has no days to import.";
  if (job.status === "failed" && job.error) lines.push(job.error);
  return lines;
}

/** Whether the page should keep refreshing to show progress. */
export const isActive = (jobs: readonly SiteImport[]) => jobs.some((j) => j.status === "running" || j.status === "undoing");

/** Whether the list offers "Remove" for the import. Running imports finish (or get marked stuck) first. */
export const canUndo = (job: SiteImport, now: Date, stuckAfterMs = 6 * 60 * 60 * 1000) =>
  job.status === "done" ||
  job.status === "failed" ||
  job.status === "undoing" ||
  (job.status === "running" && job.startedAt !== null && now.getTime() - job.startedAt.getTime() > stuckAfterMs);
