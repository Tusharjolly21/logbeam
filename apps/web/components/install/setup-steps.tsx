"use client";

import Link from "next/link";
import { useId, useState, useTransition, type ReactNode } from "react";
import { turnOnVisitorIds } from "@/app/dashboard/[siteId]/setup-actions";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CodeIcon,
  CopyIcon,
  LayersIcon,
  EyeIcon,
  PersonIcon,
  SettingsIcon,
  TerminalIcon,
} from "@/components/icons";
import { CopyPrompt } from "./copy-prompt";
import { AgentStack, Reveal, Step } from "./parts";

/** A last step that happens in LogBeam itself, such as creating a server key. */
export interface FinishStep {
  title: string;
  hint: string;
  href: string;
  label: string;
}

export interface SetupStepsProps {
  icon: ReactNode;
  title: string;
  /** One plain sentence: what the page shows once it is set up, and why that is useful. */
  children: ReactNode;
  prompt: string;
  /** Under "Copy the prompt": what the agent will do, in a few words. */
  promptHint: string;
  /**
   * The site keeps no visitor id yet (Private mode), and this feature needs one: a first step turns it on. `canEdit`
   * false shows who can.
   */
  turnOn?: { siteId: string; canEdit: boolean } | null;
  finish?: FinishStep;
  /** The raw code, for anyone who would rather add it themselves. */
  byHand?: ReactNode;
  /** For a half-width card: the copy button and the agents on two lines instead of the numbered steps. */
  compact?: boolean;
  /** Install settings with this feature ticked: set it up together with others in one prompt. */
  moreHref?: string;
}

/** Step 1 on People and Revenue: let the script keep an anonymous id, so visits can join up with an account. */
function TurnOnStep({
  n,
  siteId,
  canEdit,
}: {
  n: number;
  siteId: string;
  canEdit: boolean;
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Step
      n={n}
      icon={<PersonIcon width={16} height={16} />}
      title="Remember returning visitors"
      hint={
        error ??
        (done
          ? 'On. Your tag now needs data-mode="product": the prompt below adds it. Until then visits are still counted, just not joined up.'
          : "Keeps an anonymous id in each visitor's browser, so their visits join up once they sign in.")
      }
    >
      {done ? (
        <span
          role="status"
          className="flex items-center gap-1.5 rounded-full border border-good/30 bg-good/10 px-2.5 py-1 text-xs text-good"
        >
          <CheckIcon width={12} height={12} />
          On
        </span>
      ) : canEdit ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await turnOnVisitorIds(siteId);
              if (r.ok) setDone(true);
              else setError(r.error);
            })
          }
          className="btn btn-sm whitespace-nowrap"
        >
          {pending ? "Turning on…" : "Turn on"}
        </button>
      ) : (
        <span className="text-xs text-muted">Ask an owner or admin</span>
      )}
    </Step>
  );
}

/**
 * The empty state of a page that needs a little code: what the page is for in one sentence, then the same steps as
 * Install (copy a prompt, paste it into a coding agent), with the raw code behind "Add it by hand".
 */
export function SetupSteps({
  icon,
  title,
  children,
  prompt,
  promptHint,
  turnOn,
  finish,
  byHand,
  compact = false,
  moreHref,
}: SetupStepsProps) {
  const [preview, setPreview] = useState(false);
  const [openByHand, setOpenByHand] = useState(false);
  const id = useId();
  const promptId = `${id}-prompt`;
  const byHandId = `${id}-by-hand`;
  // Shown from the first render on: turning it on keeps the step (as "On") instead of shifting the list under the cursor.
  const [needsTurnOn] = useState(Boolean(turnOn));
  let n = 0;
  const copy = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setPreview((v) => !v)}
        aria-expanded={preview}
        aria-controls={promptId}
        title={preview ? "Hide the prompt" : "Read the prompt"}
        aria-label={preview ? "Hide the prompt" : "Read the prompt"}
        className={`btn btn-sm !px-2 ${preview ? "!text-ink" : ""}`}
      >
        <EyeIcon width={15} height={15} />
      </button>
      <CopyPrompt text={prompt} />
    </div>
  );
  const promptText = (
    <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-[0.76rem] leading-relaxed text-muted [overflow-wrap:anywhere]">
      <code className="font-mono">{prompt}</code>
    </pre>
  );
  const byHandBlock = byHand && (
    <div>
      <button
        type="button"
        aria-expanded={openByHand}
        aria-controls={byHandId}
        onClick={() => setOpenByHand((o) => !o)}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <CodeIcon width={14} height={14} />
        Add it by hand instead
        <ChevronDownIcon
          width={14}
          height={14}
          className={`transition-transform ${openByHand ? "rotate-180" : ""}`}
        />
      </button>
      <Reveal open={openByHand}>
        <div id={byHandId} className="space-y-3 pt-3 text-left text-sm">
          {byHand}
        </div>
      </Reveal>
    </div>
  );

  if (compact) {
    return (
      <div className="flex flex-col items-center px-2 py-8 text-center">
        <span className="icon-tile mb-3 flex size-10 items-center justify-center rounded-xl">
          {icon}
        </span>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">
          {children}
        </p>
        <div className="mt-4">{copy}</div>
        <p className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
          <span>Then paste it into your coding agent</span>
          <AgentStack />
        </p>
        <div className="w-full">
          <Reveal open={preview}>
            <div id={promptId} className="inset mt-4 px-4 py-3 text-left">
              {promptText}
            </div>
          </Reveal>
        </div>
        {byHandBlock && (
          <div className="mt-4 w-full max-w-md">{byHandBlock}</div>
        )}
      </div>
    );
  }

  return (
    <div className="px-1 py-8 sm:px-4">
      <div className="flex flex-col items-center text-center">
        <span className="icon-tile mb-3 flex size-10 items-center justify-center rounded-xl">
          {icon}
        </span>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
          {children}
        </p>
      </div>
      <div className="mx-auto mt-6 max-w-xl space-y-4 text-left">
        <div className="tray">
          <ol className="tray-body" aria-label={`Set up: ${title}`}>
            {needsTurnOn && turnOn && (
              <TurnOnStep
                n={++n}
                siteId={turnOn.siteId}
                canEdit={turnOn.canEdit}
              />
            )}
            <Step
              n={++n}
              icon={<CopyIcon width={16} height={16} />}
              title="Copy the prompt"
              hint={promptHint}
            >
              {copy}
            </Step>
            <Reveal open={preview}>
              <div
                id={promptId}
                className="border-b border-line bg-[var(--surface-2)] px-4 py-3"
              >
                {promptText}
              </div>
            </Reveal>
            <Step
              n={++n}
              icon={<TerminalIcon width={16} height={16} />}
              title="Paste it into your coding agent"
              hint="It finds the right files and writes the code for you."
              last={!finish}
              wideOnly
            >
              <AgentStack />
            </Step>
            {finish && (
              <Step
                n={++n}
                icon={<SettingsIcon width={16} height={16} />}
                title={finish.title}
                hint={finish.hint}
                last
              >
                <Link
                  href={finish.href}
                  className="btn btn-sm gap-1.5 whitespace-nowrap"
                >
                  {finish.label}
                  <ArrowRightIcon width={14} height={14} />
                </Link>
              </Step>
            )}
          </ol>
        </div>
        {(byHandBlock || moreHref) && (
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            {byHandBlock}
            {moreHref && (
              <Link href={moreHref} className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink">
                <LayersIcon width={14} height={14} />
                Set up more in one prompt
                <ArrowRightIcon width={14} height={14} />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
