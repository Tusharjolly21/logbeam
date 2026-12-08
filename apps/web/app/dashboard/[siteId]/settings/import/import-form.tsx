"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CodeBlock } from "@/components/code-block";
import { Segmented } from "@/components/segmented";
import { IMPORT_SOURCES, type ImportSource } from "@/lib/imports/types";
import { startImport } from "./actions";
import { SOURCE_GUIDES } from "./guides";
import { sendFile, uploadOutcome } from "@/lib/imports/upload";

/** Largest file one upload takes (importd's default cap, under Cloudflare's 100 MB request limit). */
const MAX_BYTES = 95 * 1024 * 1024;

type Phase = { kind: "idle" } | { kind: "uploading"; fraction: number } | { kind: "importing" } | { kind: "done"; ok: boolean; message: string };

/** Pick the source, read how to export from it, then upload the file. Progress shows here and in the list. */
export function ImportForm({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [source, setSource] = useState<ImportSource>("umami");
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const guide = SOURCE_GUIDES[source];
  const busy = phase.kind === "uploading" || phase.kind === "importing";

  // While the file streams in, importd stores events as it reads them: refresh the list to show the count.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [busy, router]);

  async function upload() {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setPhase({ kind: "done", ok: false, message: "The file is larger than one upload allows (95 MB). Gzip it, or split it by date range." });
      return;
    }
    setPhase({ kind: "uploading", fraction: 0 });
    const started = await startImport(siteId, source);
    if (!started.ok) {
      setPhase({ kind: "done", ok: false, message: started.error });
      return;
    }
    router.refresh();
    const res = await sendFile(started.url, started.token, file, (fraction) =>
      setPhase(fraction >= 1 ? { kind: "importing" } : { kind: "uploading", fraction }),
    );
    setPhase({ kind: "done", ...uploadOutcome(res.status, res.body) });
    setFile(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-5">
      <Segmented
        label="Import from"
        items={IMPORT_SOURCES.map((s) => ({ key: s, label: SOURCE_GUIDES[s].name, icon: <BrandMark id={s} size={14} /> }))}
        value={source}
        onChange={(k) => !busy && setSource(k as ImportSource)}
      />

      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-muted">
        {guide.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {guide.code && <CodeBlock label={guide.code.label} text={guide.code.text} copyLabel="Copy query" />}
      <p className="text-xs leading-relaxed text-muted">{guide.note}</p>

      <div className="inset flex flex-wrap items-center gap-3 p-3.5">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Export file</span>
          <input
            ref={input}
            type="file"
            accept={guide.accept}
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              if (phase.kind === "done") setPhase({ kind: "idle" });
            }}
            className="block w-full min-w-0 text-sm text-muted file:mr-3 file:rounded-[var(--radius-control)] file:border file:border-line file:bg-surface-1 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink"
          />
        </label>
        <button type="button" className="btn btn-primary" disabled={!file || busy} onClick={upload}>
          {phase.kind === "uploading" ? `Uploading ${Math.round(phase.fraction * 100)}%` : phase.kind === "importing" ? "Importing…" : `Import from ${guide.name}`}
        </button>
      </div>

      {phase.kind === "uploading" && (
        <div className="h-1.5 overflow-hidden rounded-full bg-tray" role="progressbar" aria-valuenow={Math.round(phase.fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${phase.fraction * 100}%` }} />
        </div>
      )}
      {phase.kind === "importing" && <p className="text-sm text-muted">The file is in. LogBeam is storing the last events; the list below updates as it goes.</p>}
      {phase.kind === "done" && (
        <p role={phase.ok ? "status" : "alert"} className={`text-sm ${phase.ok ? "text-good" : "text-critical"}`}>
          {phase.message}
        </p>
      )}
    </div>
  );
}
