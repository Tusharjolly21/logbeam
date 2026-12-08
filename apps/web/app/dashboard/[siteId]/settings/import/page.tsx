import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { IconTile } from "@/components/icon-tile";
import { ClockIcon, FileIcon, InboxIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { imports } from "@/lib/imports";
import { canUndo, importedUnits, importSummary, isActive, SOURCE_LABEL, statusOf, type Tone } from "@/lib/imports/view";
import { getSiteForPage } from "@/lib/sites";
import { AutoRefresh } from "./auto-refresh";
import { ImportForm } from "./import-form";
import { UndoImportForm } from "./undo-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import data · LogBeam" };

const TONE: Record<Tone, string> = {
  neutral: "",
  accent: "border-accent/30 bg-accent/5 text-accent",
  good: "border-good/30 bg-good/5 text-good",
  warning: "border-warning/35 bg-warning/10 text-warning",
  critical: "border-critical/35 bg-critical/10 text-critical",
};

export default async function ImportPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = imports();
  const jobs = service ? await service.list(site.id) : [];
  const now = new Date();

  const section = "card p-5 sm:p-6";
  return (
    <div className="max-w-3xl space-y-5">
      <AutoRefresh active={isActive(jobs)} />
      <Link href={`/dashboard/${site.id}/settings`} className="text-sm text-muted hover:text-ink">
        ← Site settings
      </Link>

      <section className={section}>
        <SectionTitle icon={<InboxIcon />} tone="teal">Import data</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Bring your history over from another analytics tool, so reports for {site.domain} start before LogBeam did. Imported visits show up in every report like the ones LogBeam collected. Days LogBeam already has are left out, so nothing counts twice, and each import can be removed again.
        </p>
        {!service ? (
          <div className="mt-4">
            <Notice tone="info">
              Imports are not set up on this server. Set <code>LOGBEAM_IMPORT_SECRET</code> (the same value as the import service) and <code>LOGBEAM_IMPORT_URL</code>.
            </Notice>
          </div>
        ) : canEdit ? (
          <ImportForm siteId={site.id} />
        ) : (
          <p className="mt-2 text-sm text-muted">Viewers cannot import data.</p>
        )}
      </section>

      {jobs.length > 0 && (
        <section className={section}>
          <SectionTitle icon={<ClockIcon />}>Imports</SectionTitle>
          <ul className="mt-4 divide-y divide-line">
            {jobs.map((job) => {
              const status = statusOf(job.status);
              return (
                <li key={job.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <IconTile size="sm">
                    <FileIcon />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <BrandMark id={job.source} size={14} />
                        {SOURCE_LABEL[job.source]}
                      </span>
                      <span className={`chip ${TONE[status.tone]}`}>{status.label}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {job.fileName || "No file yet"} · {formatDateTime(job.createdAt.toISOString(), site.timezone)}
                    </p>
                    <ul className="mt-2 space-y-0.5 text-sm text-muted">
                      {importSummary(job, site.timezone).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                  {canEdit && canUndo(job, now) && (
                    <UndoImportForm siteId={site.id} importId={job.id} events={importedUnits(job)} />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
