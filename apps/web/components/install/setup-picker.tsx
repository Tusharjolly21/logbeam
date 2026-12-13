"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { turnOnVisitorIds } from "@/app/dashboard/[siteId]/setup-actions";
import { AlertIcon, ArrowDownIcon, BoltIcon, BotIcon, CheckIcon, CodeIcon, CoinIcon, PersonIcon, RefreshIcon, TargetIcon } from "@/components/icons";
import { MAY_NOT_APPLY, NEEDS_VISITOR_IDS, SETUP_FEATURES, type SetupFeature, type SetupSelection } from "@/lib/install/setup-prompt";
import { listPhrase } from "@/lib/install/prompt-builder";
import type { FeatureMark, FeatureMarks } from "@/lib/install/feature-marks";
import { MENU_ITEM, RowMenu } from "@/components/settings/row-menu";
import { StatusPill } from "@/components/settings/settings-ui";
import { CopyPrompt } from "./copy-prompt";

const SPRING = { type: "spring", stiffness: 700, damping: 40 } as const;

interface FeatureInfo {
  title: string;
  hint: string;
  icon: ReactNode;
  /** The short name the summary line uses: "tracking script, payments and AI crawlers". */
  short: string;
}

export const FEATURE_INFO: Record<SetupFeature, FeatureInfo> = {
  script: { title: "Tracking script", hint: "Page views, visitors and where they came from.", icon: <CodeIcon width={16} height={16} />, short: "tracking script" },
  vitals: { title: "Web vitals", hint: "Page speed for real visitors.", icon: <BoltIcon width={16} height={16} />, short: "web vitals" },
  scroll: { title: "Scroll depth", hint: "How far down each page people read.", icon: <ArrowDownIcon width={16} height={16} />, short: "scroll depth" },
  problems: { title: "Site problems", hint: "Broken pages, rage clicks and forms people give up on.", icon: <AlertIcon width={16} height={16} />, short: "site problems" },
  identify: { title: "Signed-in users", hint: "People shows each user with every visit they made.", icon: <PersonIcon width={16} height={16} />, short: "signed-in users" },
  events: { title: "Key actions", hint: "Sign-ups, checkouts and clicks, ready to become goals.", icon: <TargetIcon width={16} height={16} />, short: "key actions" },
  revenue: { title: "Payments", hint: "Revenue, and which visits led to each sale.", icon: <CoinIcon width={16} height={16} />, short: "payments" },
  crawlers: { title: "AI crawlers", hint: "Which AI companies read your site. Needs a server.", icon: <BotIcon width={16} height={16} />, short: "AI crawlers" },
};

const GROUPS: readonly { name: string; features: readonly SetupFeature[] }[] = [
  { name: "On every page", features: ["script", "vitals", "scroll", "problems"] },
  { name: "In your app's code", features: ["identify", "events", "revenue", "crawlers"] },
];

/**
 * "One prompt for tracking script, payments and AI crawlers." for the copy step's hint. `updateTag`: the script is
 * picked to bring an existing tag up to date (Product mode), so it is named as that.
 */
export function selectionSummary(features: readonly SetupFeature[], { updateTag = false }: { updateTag?: boolean } = {}): string {
  if (features.length === 0) return "Pick at least one thing below.";
  if (features.length === 1 && features[0] === "script") {
    return updateTag ? "It updates the LogBeam tag on your pages for Product mode." : "It has your key and says where the script goes for your framework.";
  }
  const skips = features.some((f) => MAY_NOT_APPLY.includes(f)) ? " Parts that don't fit your site are skipped." : "";
  const names = features.map((f) => (f === "script" && updateTag ? "the tag update" : FEATURE_INFO[f].short));
  return `One prompt for ${listPhrase(names)}.${skips}`;
}

/** A round check that fills with the accent, springing in. */
function Check({ on }: { on: boolean }) {
  const reduce = useReducedMotion();
  return (
    <span
      aria-hidden
      className={`flex size-[22px] shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${on ? "border-transparent bg-accent text-white" : "border-line-strong bg-[var(--surface-1)] text-transparent"}`}
    >
      <motion.span initial={false} animate={{ scale: on ? 1 : 0.4, opacity: on ? 1 : 0 }} transition={reduce ? { duration: 0 } : SPRING} className="flex">
        <CheckIcon width={12} height={12} strokeWidth={2} />
      </motion.span>
    </span>
  );
}

function FeatureTile({ feature, on }: { feature: SetupFeature; on: boolean }) {
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] transition-colors ${on ? "text-ink" : "text-muted"}`} aria-hidden>
      {FEATURE_INFO[feature].icon}
    </span>
  );
}

function FeatureText({ feature, hint }: { feature: SetupFeature; hint?: string }) {
  const info = FEATURE_INFO[feature];
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-sm">{info.title}</span>
      <span className="block text-xs text-muted">{hint ?? info.hint}</span>
    </span>
  );
}

/**
 * A feature that already works: no checkbox, just its status, and "Set it up again" in the ⋯ menu for a site that
 * moved to a new codebase. Picking it turns it back into an ordinary ticked row.
 */
function DoneRow({ feature, mark, onPick }: { feature: SetupFeature; mark: FeatureMark; onPick: () => void }) {
  const title = FEATURE_INFO[feature].title;
  return (
    <div className="flex w-full items-center gap-3.5 px-4 py-3" data-done={feature}>
      <FeatureTile feature={feature} on />
      <FeatureText feature={feature} />
      <span title={mark.detail} className="shrink-0">
        <StatusPill tone={mark.tone}>{mark.label}</StatusPill>
      </span>
      <RowMenu label={`More for ${title}`}>
        <button type="button" data-close className={MENU_ITEM} onClick={onPick}>
          <RefreshIcon width={15} height={15} />
          Set it up again
        </button>
      </RowMenu>
    </div>
  );
}

function Row({ feature, on, onToggle, hint }: { feature: SetupFeature; on: boolean; onToggle: () => void; hint?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className="picker-row flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)]"
    >
      <FeatureTile feature={feature} on={on} />
      <FeatureText feature={feature} hint={hint} />
      <Check on={on} />
    </button>
  );
}

/** Why a row can't be ticked yet, in the row itself: the one line a first-time user needs. */
export const NEEDS_IDS_HINT = "Needs Product mode, which remembers visitors. Turn it on to add this.";

/**
 * Signed-in users or Payments on a Private mode site. Ticking it alone would do nothing (visits only join up with a
 * person or a sale through an id kept in the browser), so the row says why it's off and turns ids on in one tap. Ids
 * are site-wide, so the tap ticks every row that needed them.
 */
function NeedsIdsRow({ siteId, feature, onTurnedOn }: { siteId: string; feature: SetupFeature; onTurnedOn: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const info = FEATURE_INFO[feature];
  return (
    <div className="flex w-full items-center gap-3.5 px-4 py-3" data-needs-ids={feature}>
      <FeatureTile feature={feature} on={false} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{info.title}</span>
        <span className="block text-xs text-muted" role={error ? "alert" : undefined}>
          {error ?? NEEDS_IDS_HINT}
        </span>
      </span>
      <button
        type="button"
        disabled={pending}
        aria-label={`Turn on Product mode and add ${info.title}`}
        title="Switches this site to Product mode, then adds it to the prompt"
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await turnOnVisitorIds(siteId);
            if (!r.ok) return setError(r.error);
            onTurnedOn();
            router.refresh();
          })
        }
        className="btn btn-sm shrink-0 whitespace-nowrap"
      >
        {pending ? "Turning on…" : "Turn on"}
      </button>
    </div>
  );
}

export interface SetupPickerProps {
  siteId: string;
  selection: SetupSelection;
  onChange: (next: SetupSelection) => void;
  /** Whether the site already keeps visitor ids (Product mode). */
  productMode: boolean;
  /** The prompt the picks make, copied again from the bottom so a long list needs no scrolling back up. */
  prompt: string | null;
  /** What already works on the site ("On", "Connected"): those rows show their status instead of a checkbox. */
  marks?: FeatureMarks;
}

/**
 * "What the prompt sets up": every feature a coding agent can add, as rows to tick. However many are picked, the copy
 * step above stays one prompt.
 */
export function SetupPicker({ siteId, selection, onChange, productMode, prompt, marks = {} }: SetupPickerProps) {
  const picked = SETUP_FEATURES.filter((f) => selection[f]);
  // "Select all" means everything still to set up; what already works stays as it is unless picked again by hand.
  // A mark that needs an update (an old tag) counts as still to set up.
  // Without visitor ids these rows can't be ticked: they explain why and turn ids on instead.
  const locked = (f: SetupFeature) => !productMode && NEEDS_VISITOR_IDS.includes(f) && !marks[f];
  const open = SETUP_FEATURES.filter((f) => (!marks[f] || marks[f]!.update) && !locked(f));
  const all = open.length > 0 && open.every((f) => selection[f]);
  const turnedOn = () => onChange({ ...selection, ...Object.fromEntries(NEEDS_VISITOR_IDS.filter((f) => !marks[f]).map((f) => [f, true])) });
  const setAll = (on: boolean) => onChange(Object.fromEntries(SETUP_FEATURES.map((f) => [f, on && open.includes(f)])) as Record<SetupFeature, boolean>);
  return (
    <div id="setup-everything" className="scroll-mt-24">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">
          What the prompt sets up <span className="font-normal text-muted">· tick what you want; it all goes in one prompt</span>
        </h3>
        {open.length > 0 && (
          <button type="button" onClick={() => setAll(!all)} className="shrink-0 text-xs text-muted transition-colors hover:text-ink">
            {all ? "Clear" : "Select all"}
          </button>
        )}
      </div>
      <div className="mt-2 space-y-3">
        {GROUPS.map((g) => (
          <div key={g.name} className="tray">
            <p className="px-4 pb-1.5 pt-2.5 text-xs text-muted">{g.name}</p>
            <div className="tray-body divide-y divide-[var(--border)]" role="group" aria-label={g.name}>
              {g.features.map((f) => {
                const mark = marks[f];
                const toggle = () => onChange({ ...selection, [f]: !selection[f] });
                if (locked(f)) return <NeedsIdsRow key={f} siteId={siteId} feature={f} onTurnedOn={turnedOn} />;
                return mark && !selection[f] ? <DoneRow key={f} feature={f} mark={mark} onPick={toggle} /> : <Row key={f} feature={f} on={selection[f]} onToggle={toggle} hint={mark?.update ? mark.detail : undefined} />;
              })}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[14px] border border-line px-4 py-3">
          <p className="min-w-0 grow basis-56 text-xs text-muted" aria-live="polite">
            {picked.length ? selectionSummary(picked, { updateTag: Boolean(marks.script?.update) }) : open.length ? "Pick at least one thing above." : "Everything here is set up."}
          </p>
          <CopyPrompt text={prompt ?? ""} disabled={!prompt} />
        </div>
      </div>
    </div>
  );
}
