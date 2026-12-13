"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { ArrowRightIcon, ChevronDownIcon, CodeIcon, CopyIcon, EyeIcon, PulseIcon, TerminalIcon } from "@/components/icons";
import { addonTag, INSTALL_ADDONS, type InstallAddon } from "@/lib/install/agent-prompt";
import { chosen, initialSelection, NEEDS_VISITOR_IDS, type SetupFeature, type SetupPromptContext, type SetupSelection, setupPrompt, usableSelection } from "@/lib/install/setup-prompt";
import { installView, type InstallView } from "@/lib/install-status/status";
import { ON_MARK, TAG_UPDATE_MARK, type FeatureMarks } from "@/lib/install/feature-marks";
import type { InstallStatus } from "@/lib/install-status/types";
import { CopyPrompt } from "./copy-prompt";
import { ModeRow } from "./mode-choice";
import type { SiteMode } from "@/lib/site-mode";
import { AgentStack, LivePill, Reveal, Step } from "./parts";
import { SetupPicker, selectionSummary } from "./setup-picker";
import { useInstallStatus } from "./use-install-status";

export interface InstallStepsProps {
  domain: string;
  /** The whole prompt, as copied: null while nothing is picked. */
  prompt: string | null;
  /** Under "Copy the setup prompt": what the prompt covers. */
  promptHint: string;
  /** The tags to paste by hand: the tracking tag, then the chosen add-ons. */
  tags: string;
  publicKey: string;
  modeLabel: string;
  view: InstallView;
  /** "What the prompt sets up", shown under the steps on the full page. */
  picker?: ReactNode;
  /** Only the three steps, with a link to the full setup page (`moreHref`) for add-ons and adding it by hand. */
  compact?: boolean;
  moreHref?: string;
  /** Where to go once the first visit has arrived: step 3 then offers it as a button. */
  doneHref?: string;
  /** Above the steps on the full page: how the site counts (its mode), with the switch. */
  modeRow?: ReactNode;
  /** Step 3's line while visits arrive but the tag still needs the prompt's update. */
  liveHint?: string;
}

/**
 * The Install section: copy a ready prompt, paste it into a coding agent, open the site and watch the live check turn
 * green. The picker below chooses what that one prompt sets up; the raw tags and key sit behind "Add it by hand instead".
 */
export function InstallSteps({ domain, prompt, promptHint, tags, publicKey, modeLabel, view, picker, compact = false, moreHref, doneHref, modeRow, liveHint }: InstallStepsProps) {
  const [preview, setPreview] = useState(false);
  const [byHand, setByHand] = useState(false);
  const live = view.tone === "good";
  return (
    <div className="mt-4 space-y-5">
      {modeRow}
      <div className="tray">
        <ol className="tray-body" aria-label="Install steps">
          <Step n={1} icon={<CopyIcon width={16} height={16} />} title="Copy the setup prompt" hint={promptHint}>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!prompt}
                onClick={() => setPreview((v) => !v)}
                aria-expanded={preview}
                aria-controls="install-prompt"
                title={preview ? "Hide the prompt" : "Read the prompt"}
                aria-label={preview ? "Hide the prompt" : "Read the prompt"}
                className={`btn btn-sm !px-2 ${preview ? "!text-ink" : ""}`}
              >
                <EyeIcon width={15} height={15} />
              </button>
              <CopyPrompt text={prompt ?? ""} disabled={!prompt} />
            </div>
          </Step>
          <Reveal open={preview && Boolean(prompt)}>
            <div id="install-prompt" className="border-b border-line bg-[var(--surface-2)] px-4 py-3">
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-[0.76rem] leading-relaxed text-muted [overflow-wrap:anywhere]">
                <code className="font-mono">{prompt}</code>
              </pre>
            </div>
          </Reveal>
          <Step n={2} icon={<TerminalIcon width={16} height={16} />} title="Paste it into your coding agent" hint="Claude Code, Codex, Cursor, Copilot, Windsurf or Gemini, opened in your project." wideOnly>
            <AgentStack />
          </Step>
          <Step n={3} icon={<PulseIcon width={16} height={16} />} title={live ? view.title : `Open ${domain}`} hint={live ? (liveHint ?? view.detail) : "This turns green on the first visit. It updates by itself."} last>
            <div className="flex items-center gap-2">
              <span role="status" aria-live="polite" aria-label={`${view.title}. ${view.detail}`}>
                <LivePill view={view} />
              </span>
              {live && doneHref && (
                <Link href={doneHref} className="btn btn-primary btn-sm gap-1.5 whitespace-nowrap">
                  Open dashboard
                  <ArrowRightIcon width={14} height={14} />
                </Link>
              )}
            </div>
          </Step>
        </ol>
      </div>
      {compact ? (
        moreHref && (
          <Link href={moreHref} className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink">
            Set up more in the same prompt, or add it by hand
            <ArrowRightIcon width={14} height={14} />
          </Link>
        )
      ) : (
        <>

          {picker}
          <div>
            <button type="button" aria-expanded={byHand} aria-controls="install-by-hand" onClick={() => setByHand((o) => !o)} className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink">
              <CodeIcon width={14} height={14} />
              Add it by hand instead
              <ChevronDownIcon width={14} height={14} className={`transition-transform ${byHand ? "rotate-180" : ""}`} />
            </button>
            <Reveal open={byHand}>
              <div id="install-by-hand" className="space-y-3 pt-3">
                <div className="inset overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2">
                    <span className="text-xs text-muted">
                      In the <code className="font-mono">&lt;head&gt;</code> of every page on {domain}
                    </span>
                    <CopyButton text={tags} />
                  </div>
                  <pre className="overflow-x-auto p-3.5 text-[0.78rem] leading-relaxed">
                    <code className="font-mono">{tags}</code>
                  </pre>
                </div>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span>Key</span>
                  <code className="font-mono text-ink">{publicKey}</code>
                  <span aria-hidden>·</span>
                  <span>{modeLabel}</span>
                  <span className="basis-full">The key is public: it can only send events, never read them.</span>
                </p>
                <p className="text-xs text-muted">Built your site with Webflow, Framer, WordPress or Shopify? Paste the tag into its custom code setting for the page head.</p>
              </div>
            </Reveal>
          </div>
        </>
      )}
    </div>
  );
}

export interface InstallPanelProps {
  siteId: string;
  domain: string;
  /** The site's tracking tag (key and mode filled in). */
  snippet: string;
  publicKey: string;
  modeLabel: string;
  addonSrc: Record<InstallAddon, string>;
  initialStatus: InstallStatus | null;
  /** Whether the site keeps visitor ids, which People and Revenue need. */
  productMode: boolean;
  /** Everything the prompt names: hosts, origins, endpoints and settings links. */
  setup: SetupPromptContext;
  /** Picked when the page opens: everything not set up yet, or a feature page's "set up more" link. The script is added while it isn't live. */
  initialFeatures?: readonly SetupFeature[];
  compact?: boolean;
  moreHref?: string;
  doneHref?: string;
  /**
   * What already works besides the script, read on the server with readFeatureMarks. Required: a page that left it
   * out showed every working feature as not set up. The script's mark follows the live check.
   */
  marks: FeatureMarks;
  /**
   * The site is in Product mode but its tag still sends no ids (see tagNeedsIds): the script is picked again so the
   * prompt rewrites the tag, and the page says so here instead of in a notice with a raw tag.
   */
  tagOutdated?: boolean;
}

/**
 * What the prompt should hold right after the mode changes: on a live site the script again, so the agent rewrites the
 * tag for the new mode (the tag is what stores, or doesn't store, the id); in Product mode also signed-in users and
 * payments, which that mode is for, unless they already work.
 */
export function afterModeSwitch(selection: SetupSelection, mode: SiteMode, live: boolean, marks: FeatureMarks): SetupSelection {
  const next: Record<SetupFeature, boolean> = { ...selection };
  if (live) next.script = true;
  if (mode === "product") for (const f of NEEDS_VISITOR_IDS) if (!marks[f]) next[f] = true;
  return next;
}

/** The Install section with its state: what the prompt sets up, the prompt it makes, and the live first-event check. */
export function InstallPanel({ siteId, domain, snippet, publicKey, modeLabel, addonSrc, initialStatus, productMode, setup, initialFeatures = [], compact, moreHref, doneHref, marks, tagOutdated = false }: InstallPanelProps) {
  const [selection, setSelection] = useState<SetupSelection>(() => initialSelection(initialFeatures, installView(initialStatus, domain).tone === "good" && !tagOutdated));
  const usable = useMemo(() => usableSelection(selection, productMode), [selection, productMode]);
  const prompt = useMemo(() => setupPrompt(usable, setup), [usable, setup]);
  const tags = [snippet, ...INSTALL_ADDONS.filter((a) => selection[a]).map((a) => addonTag(addonSrc[a]))].join("\n");
  const status = useInstallStatus(siteId, initialStatus);
  const view = installView(status, domain);
  const live = view.tone === "good";
  const outdated = tagOutdated && productMode;
  const shown: FeatureMarks = outdated ? { ...marks, script: TAG_UPDATE_MARK } : live ? { ...marks, script: ON_MARK } : marks;
  return (
    <InstallSteps
      domain={domain}
      prompt={prompt}
      promptHint={selectionSummary(chosen(usable), { updateTag: outdated && usable.script })}
      tags={tags}
      publicKey={publicKey}
      modeLabel={modeLabel}
      view={view}
      picker={<SetupPicker siteId={siteId} selection={usable} onChange={setSelection} productMode={productMode} prompt={prompt} marks={shown} />}
      compact={compact}
      moreHref={moreHref}
      doneHref={doneHref}
      modeRow={compact ? undefined : <ModeRow siteId={siteId} mode={productMode ? "product" : "private"} live={live} onSwitched={(m) => setSelection((s) => afterModeSwitch(s, m, live, marks))} />}
      liveHint={outdated ? "Visits count. Once the prompt has run, they join up with people too." : undefined}
    />
  );
}
