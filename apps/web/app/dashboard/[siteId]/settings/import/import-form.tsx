"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CodeBlock } from "@/components/code-block";
import { ChevronDownIcon, UploadIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { RowBody, RowTile, SettingsRow } from "@/components/settings/settings-ui";
import { IMPORT_SOURCES, type ImportSource } from "@/lib/imports/types";
import { startImport } from "./actions";
import { SOURCE_GUIDES } from "./guides";
import { sendFile, uploadOutcome } from "@/lib/imports/upload";

/** Largest file one upload takes (importd's default cap, under Cloudflare's 100 MB request limit). */
const MAX_BYTES = 95 * 1024 * 1024;

type Phase = { kind: "idle" } | { kind: "uploading"; fraction: number } | { kind: "importing" } | { kind: "done"; ok: boolean; message: string };

/** One row per source: open one to read how to export from it and upload the file. Progress shows there and in the list. */
export function ImportForm({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [source, setSource] = useState<ImportSource | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const busy = phase.kind === "uploading" || phase.kind === "importing";

  // While the file streams in, importd stores events as it reads them: refresh the list to show the count.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [busy, router]);

  async function upload() {
    if (!file || !source) return;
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
    <>
      {IMPORT_SOURCES.map((s) => {
        const g = SOURCE_GUIDES[s];
        const open = source === s;
        return (
          <SettingsRow
            key={s}
            id={`import-${s}`}
            icon={<RowTile><BrandMark id={s} size={20} /></RowTile>}
            title={g.name}
            hint={g.blurb}
            control={
              <button type="button" className="btn btn-sm gap-1" aria-expanded={open} disabled={busy && !open} onClick={() => {
                  if (busy) return;
                  setSource(open ? null : s);
                  setFile(null);
                  setPhase({ kind: "idle" });
                }}>
                {open ? "Close" : "Import"}
                <ChevronDownIcon width={14} height={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
              </button>
            }
          >
            <Reveal open={open}>
              <RowBody>
                <ol className="space-y-2.5">
                  {g.steps.map((step, i) => (
                    <li key={step} className="flex gap-3 text-sm leading-relaxed">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-line bg-[var(--surface-2)] text-[0.65rem] font-medium tabular-nums text-muted" aria-hidden>
                        {i + 1}
                      </span>
                      <span className="text-muted">{step}</span>
                    </li>
                  ))}
                </ol>
                {g.code && <CodeBlock label={g.code.label} text={g.code.text} copyLabel="Copy query" />}
                <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${file ? "border-accent/50 bg-accent/5" : "border-line-strong hover:bg-[var(--surface-2)]"}`}>
                  <span className="flex size-9 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-1)] text-muted" aria-hidden>
                    <UploadIcon width={16} height={16} />
                  </span>
                  <span className="text-sm">{file ? file.name : `Choose your ${g.name} export`}</span>
                  <span className="text-xs text-muted">{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `${g.accept.split(",").filter((a) => a.startsWith(".")).join(", ")} · up to 95 MB`}</span>
                  <input
                    ref={input}
                    type="file"
                    accept={g.accept}
                    disabled={busy}
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      if (phase.kind === "done") setPhase({ kind: "idle" });
                    }}
                    className="sr-only"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="min-w-0 grow basis-56 text-xs leading-relaxed text-muted">{g.note}</p>
                  <button type="button" className="btn btn-primary btn-sm" disabled={!file || busy} onClick={upload}>
                    {phase.kind === "uploading" ? `Uploading ${Math.round(phase.fraction * 100)}%` : phase.kind === "importing" ? "Importing…" : `Import from ${g.name}`}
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
              </RowBody>
            </Reveal>
          </SettingsRow>
        );
      })}
    </>
  );
}
