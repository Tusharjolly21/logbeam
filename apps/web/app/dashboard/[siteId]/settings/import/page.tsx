import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { InboxIcon } from "@/components/icons";
import { LogoStack } from "@/components/settings/logo-stack";
import { RowBody, RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill, type StatusTone } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatZonedDateTime } from "@/lib/format";
import { imports } from "@/lib/imports";
import { canUndo, importedUnits, importSummary, isActive, SOURCE_LABEL, statusOf, type Tone } from "@/lib/imports/view";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { AutoRefresh } from "./auto-refresh";
import { ImportForm } from "./import-form";
import { UndoImportForm } from "./undo-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import data · LogBeam" };

/** The tools LogBeam imports from, shown as the page's logos. */
const SOURCE_MARKS = [
  { name: "Umami", mark: "umami" },
  { name: "PostHog", mark: "posthog" },
  { name: "Plausible", mark: "plausible" },
] as const;

/** An import's status, in the settings pill's tones. */
const PILL: Record<Tone, StatusTone> = { neutral: "off", accent: "busy", good: "good", warning: "waiting", critical: "bad" };

/** Import data: one row per tool to bring history over from, then every import so far with its result. */
export default async function ImportPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = imports();
  const jobs = service ? await service.list(site.id) : [];
  const now = new Date();

  return (
    <div className="space-y-7 pb-4">
      <AutoRefresh active={isActive(jobs)} />
      <SettingsIntro icon={<InboxIcon width={18} height={18} />} title="Import data" aside={<LogoStack label="Imports from" marks={SOURCE_MARKS} />}>
        Bring your history over from another tool, so reports for {site.domain} start before LogBeam did.
      </SettingsIntro>

      <SettingsGroup
        title="Import from"
        hint="Imported visits show up in every report, like the ones LogBeam collects."
        footer={<p className="text-xs text-muted">Days LogBeam already has are left out, so nothing counts twice. Each import can be removed again.</p>}
      >
        {!service ? (
          <div className="p-4">
            <Notice tone="info">
              Imports are not set up on this server. Set <code>LOGBEAM_IMPORT_SECRET</code> (the same value as the import service) and <code>LOGBEAM_IMPORT_URL</code>.
            </Notice>
          </div>
        ) : canEdit ? (
          <ImportForm siteId={site.id} />
        ) : (
          <p className="px-4 py-3.5 text-sm text-muted">Viewers cannot import data.</p>
        )}
      </SettingsGroup>

      {jobs.length > 0 && (
        <SettingsGroup title="Past imports" hint="Newest first. While one runs, this list updates by itself.">
          {jobs.map((job) => {
            const status = statusOf(job.status);
            return (
              <SettingsRow
                key={job.id}
                icon={
                  <RowTile>
                    <BrandMark id={job.source} size={20} />
                  </RowTile>
                }
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {SOURCE_LABEL[job.source]}
                    <StatusPill tone={PILL[status.tone]}>{status.label}</StatusPill>
                  </span>
                }
                hint={<span className="block truncate">{`${job.fileName || "No file yet"} · ${formatZonedDateTime(job.createdAt.toISOString(), clock.zone)}`}</span>}
                control={canEdit && canUndo(job, now) ? <UndoImportForm siteId={site.id} importId={job.id} events={importedUnits(job)} /> : undefined}
              >
                <RowBody>
                  <ul className="space-y-1 text-sm leading-relaxed text-muted">
                    {importSummary(job, site.timezone).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </RowBody>
              </SettingsRow>
            );
          })}
        </SettingsGroup>
      )}
    </div>
  );
}
