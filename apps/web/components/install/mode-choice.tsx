"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { setSiteMode } from "@/app/dashboard/[siteId]/setup-actions";
import { CheckIcon, ChevronDownIcon, PersonIcon, ShieldIcon } from "@/components/icons";
import { MODE_INFO, modeInfo, siteMode, type SiteMode } from "@/lib/site-mode";
import { Reveal } from "./parts";

const MODES: readonly SiteMode[] = ["private", "product"];

export function ModeGlyph({ mode, size = 16 }: { mode: SiteMode; size?: number }) {
  return mode === "product" ? <PersonIcon width={size} height={size} /> : <ShieldIcon width={size} height={size} />;
}

/** One mode as a card: its icon, name, what it gets you and what it asks. `control` is the radio or the button around it. */
function ModeCardBody({ mode, recommended = false }: { mode: SiteMode; recommended?: boolean }) {
  const info = MODE_INFO[mode];
  return (
    <span className="flex min-w-0 flex-1 gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
        <ModeGlyph mode={mode} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-sm font-medium">{info.plain}</span>
          <span className="text-xs text-muted">
            {info.name}
            {recommended ? " · recommended" : ""}
          </span>
        </span>
        <span className="mt-1.5 block space-y-1">
          {info.gets.map((g) => (
            <span key={g} className="flex items-start gap-1.5 text-xs text-muted">
              <CheckIcon width={12} height={12} className="mt-0.5 shrink-0 text-good" aria-hidden />
              <span>{g}</span>
            </span>
          ))}
        </span>
        <span className="mt-1.5 block text-xs leading-relaxed text-muted">{info.caveat}</span>
      </span>
    </span>
  );
}

const CARD =
  "flex cursor-pointer gap-3 rounded-xl border border-line p-3.5 text-left transition-colors hover:border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent/[0.05] has-[:checked]:shadow-[0_0_0_3px_var(--accent-wash)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)]";

/**
 * The two modes as radio cards inside a form (`name="mode"`), each saying in plain words what it gets you and what it
 * asks: the add-site form's choice.
 */
export function ModeCards({ defaultMode }: { defaultMode: SiteMode }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {MODES.map((m) => (
        <label key={m} className={CARD}>
          <input type="radio" name="mode" value={m} defaultChecked={m === defaultMode} className="sr-only" />
          <ModeCardBody mode={m} recommended={m === "private"} />
        </label>
      ))}
    </div>
  );
}

/**
 * At the top of the setup pages: how this site counts, in one line, and the two modes side by side behind "Change".
 * Picking one saves it at once and `onSwitched` re-picks what the prompt should redo (the tag, on a live site), so
 * the tag it writes always matches the mode.
 */
export function ModeRow({ siteId, mode: current, live, onSwitched }: { siteId: string; mode: string; live: boolean; onSwitched?: (mode: SiteMode) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [switched, setSwitched] = useState<SiteMode | null>(null);
  const mode = siteMode(current);
  const info = modeInfo(mode);
  const pick = (next: SiteMode) => {
    if (next === mode || pending) return;
    start(async () => {
      setError(null);
      const r = await setSiteMode(siteId, next);
      if (!r.ok) return setError(r.error);
      setSwitched(next);
      onSwitched?.(next);
      router.refresh();
    });
  };
  let note: ReactNode = null;
  if (error) note = <span role="alert" className="text-critical">{error}</span>;
  else if (switched && live) note = <>Saved. The setup prompt below now also updates the tag on your pages: copy it again and paste it into your agent.</>;
  else if (switched) note = <>Saved. The setup prompt below now sets up {MODE_INFO[switched].name}.</>;
  return (
    <div className="tray" data-mode-row={mode}>
      <div className="tray-body">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
            <ModeGlyph mode={mode} />
          </span>
          <div className="min-w-[11rem] flex-1">
            <p className="text-sm">
              {info.plain} <span className="text-muted">· {info.name}</span>
            </p>
            <p className="text-xs text-muted">{info.summary}</p>
          </div>
          <button type="button" className="btn btn-sm ml-[3.125rem] shrink-0 gap-1 sm:ml-0" aria-expanded={open} aria-controls={`mode-${siteId}`} onClick={() => setOpen((o) => !o)}>
            {open ? "Done" : "Change"}
            <ChevronDownIcon width={14} height={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        </div>
        <Reveal open={open}>
          <div id={`mode-${siteId}`} className="space-y-2.5 border-t border-line px-4 py-3.5">
            <div role="radiogroup" aria-label="How LogBeam counts on this site" className="grid gap-2 sm:grid-cols-2">
              {MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={m === mode}
                  disabled={pending}
                  onClick={() => pick(m)}
                  className={`${CARD} disabled:cursor-wait ${m === mode ? "!border-accent bg-accent/[0.05] shadow-[0_0_0_3px_var(--accent-wash)]" : ""}`}
                >
                  <ModeCardBody mode={m} recommended={m === "private"} />
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted" aria-live="polite">
              {pending ? "Saving…" : (note ?? "You can switch any time. Visits keep counting either way.")}
            </p>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
