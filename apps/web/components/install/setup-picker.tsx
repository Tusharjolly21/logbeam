"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { turnOnVisitorIds } from "@/app/dashboard/[siteId]/setup-actions";
import { AlertIcon, ArrowDownIcon, BoltIcon, BotIcon, CheckIcon, CodeIcon, CoinIcon, PersonIcon, TargetIcon } from "@/components/icons";
import { NEEDS_VISITOR_IDS, SETUP_FEATURES, type SetupFeature, type SetupSelection } from "@/lib/install/setup-prompt";
import { listPhrase } from "@/lib/install/prompt-builder";
import type { FeatureMark, FeatureMarks } from "@/lib/install/feature-marks";
import { StatusPill } from "@/components/settings/settings-ui";
import { CopyPrompt } from "./copy-prompt";
import { Reveal } from "./parts";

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

/** "One prompt for tracking script, payments and AI crawlers." for the copy step's hint. */
export function selectionSummary(features: readonly SetupFeature[]): string {
  if (features.length === 0) return "Pick at least one thing below.";
  if (features.length === 1 && features[0] === "script") return "It has your key and says where the script goes for your framework.";
  return `One prompt for ${listPhrase(features.map((f) => FEATURE_INFO[f].short))}.`;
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

function Row({ feature, on, mark, onToggle }: { feature: SetupFeature; on: boolean; mark?: FeatureMark; onToggle: () => void }) {
  const info = FEATURE_INFO[feature];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className="picker-row flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)]"
    >
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] transition-colors ${on ? "text-ink" : "text-muted"}`} aria-hidden>
        {info.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm">
          {info.title}
          {mark && (
            <span title={mark.detail} className="[&>span]:px-2 [&>span]:py-px [&>span]:text-[0.6875rem]">
              <StatusPill tone={mark.tone}>{mark.label}</StatusPill>
            </span>
          )}
        </span>
        <span className="block text-xs text-muted">{info.hint}</span>
      </span>
      <Check on={on} />
    </button>
  );
}

/** Shown while People or Revenue is picked on a site that keeps no visitor id: one button switches it on first. */
function VisitorIdsNotice({ siteId, picked }: { siteId: string; picked: readonly SetupFeature[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-line bg-[var(--surface-2)] px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-1)] text-ink" aria-hidden>
        <PersonIcon width={16} height={16} />
      </span>
      <div className="min-w-[12rem] flex-1">
        <p className="text-sm">Turn on visitor ids first</p>
        <p className="text-xs text-muted">
          {error ?? `${listPhrase(picked.map((f) => FEATURE_INFO[f].title))} need${picked.length === 1 ? "s" : ""} an anonymous id in each browser, so visits join up with a person or a payment.`}
        </p>
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await turnOnVisitorIds(siteId);
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
        className="btn btn-sm ml-[3.125rem] whitespace-nowrap sm:ml-0"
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
  /** What already works on the site ("On", "Connected"), so the list does not read like a to-do list. */
  marks?: FeatureMarks;
}

/**
 * "What the prompt sets up": every feature a coding agent can add, as rows to tick. However many are picked, the copy
 * step above stays one prompt.
 */
export function SetupPicker({ siteId, selection, onChange, productMode, prompt, marks = {} }: SetupPickerProps) {
  const picked = SETUP_FEATURES.filter((f) => selection[f]);
  const all = picked.length === SETUP_FEATURES.length;
  const needIds = productMode ? [] : NEEDS_VISITOR_IDS.filter((f) => selection[f]);
  const setAll = (on: boolean) => onChange(Object.fromEntries(SETUP_FEATURES.map((f) => [f, on])) as Record<SetupFeature, boolean>);
  return (
    <div id="setup-everything" className="scroll-mt-24">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">
          What the prompt sets up <span className="font-normal text-muted">· pick as many as you like, it stays one prompt</span>
        </h3>
        <button type="button" onClick={() => setAll(!all)} className="shrink-0 text-xs text-muted transition-colors hover:text-ink">
          {all ? "Clear" : "Select all"}
        </button>
      </div>
      <div className="mt-2 space-y-3">
        {GROUPS.map((g) => (
          <div key={g.name} className="tray">
            <p className="px-4 pb-1.5 pt-2.5 text-xs text-muted">{g.name}</p>
            <div className="tray-body divide-y divide-[var(--border)]" role="group" aria-label={g.name}>
              {g.features.map((f) => (
                <Row key={f} feature={f} on={selection[f]} mark={marks[f]} onToggle={() => onChange({ ...selection, [f]: !selection[f] })} />
              ))}
              {g.features.some((f) => NEEDS_VISITOR_IDS.includes(f)) && (
                <Reveal open={needIds.length > 0}>
                  <VisitorIdsNotice siteId={siteId} picked={needIds} />
                </Reveal>
              )}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[14px] border border-line px-4 py-3">
          <p className="min-w-0 flex-1 text-xs text-muted" aria-live="polite">
            {picked.length ? selectionSummary(picked) : "Pick at least one thing above."}
          </p>
          <CopyPrompt text={prompt ?? ""} disabled={!prompt} />
        </div>
      </div>
    </div>
  );
}
