"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CopyButton } from "@/components/copy-button";
import { ArrowDownIcon, ArrowRightIcon, BoltIcon, CheckIcon, ChevronDownIcon, CodeIcon, CopyIcon, EyeIcon, PulseIcon, TerminalIcon } from "@/components/icons";
import { Switch } from "@/components/switch";
import { CODING_AGENTS } from "@/lib/install/agents";
import { addonTag, agentInstallPrompt, INSTALL_ADDONS, type InstallAddon } from "@/lib/install/agent-prompt";
import { installView, type InstallView } from "@/lib/install-status/status";
import type { InstallStatus } from "@/lib/install-status/types";
import { CopyPrompt } from "./copy-prompt";
import { useInstallStatus } from "./use-install-status";

const ADDON_INFO: Record<InstallAddon, { title: string; hint: string; icon: ReactNode }> = {
  vitals: { title: "Web vitals", hint: "Page speed for real visitors.", icon: <BoltIcon width={16} height={16} /> },
  scroll: { title: "Scroll depth", hint: "How far down each page people read.", icon: <ArrowDownIcon width={16} height={16} /> },
};

const SPRING = { type: "spring", stiffness: 420, damping: 38 } as const;

/** The agents' logos, overlapping a little, each named on hover and for screen readers. */
function AgentStack() {
  return (
    <span className="flex items-center" role="list" aria-label={`Works with ${CODING_AGENTS.map((a) => a.name).join(", ")}`}>
      {CODING_AGENTS.map((a, i) => (
        <span
          key={a.name}
          role="listitem"
          title={a.name}
          aria-label={a.name}
          className="flex size-6 items-center justify-center rounded-full border border-line bg-[var(--surface-1)] shadow-[0_0_0_2px_var(--surface-1)]"
          style={{ marginLeft: i === 0 ? 0 : -6, zIndex: CODING_AGENTS.length - i }}
        >
          <BrandMark id={a.mark} size={12} />
        </span>
      ))}
    </span>
  );
}

/** "Waiting" with a pulsing dot, or "Live" with a check, as a small pill. */
function LivePill({ view }: { view: InstallView }) {
  const live = view.tone === "good";
  const dot = view.tone === "waiting" ? "bg-warning" : "bg-muted";
  return (
    <span className={`flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs ${live ? "border-good/30 bg-good/10 text-good" : "border-line bg-[var(--surface-2)] text-muted"}`}>
      {live ? (
        <CheckIcon width={12} height={12} />
      ) : (
        <span className="relative flex size-2 shrink-0" aria-hidden>
          <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden ${dot}`} />
          <span className={`relative inline-flex size-2 rounded-full ${dot}`} />
        </span>
      )}
      {live ? "Live" : view.tone === "waiting" ? "Waiting" : "Checking"}
    </span>
  );
}

function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : SPRING}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A numbered step: an icon on a soft tile with its number, a name and a muted line, and its control at the end (under
 * the text on a phone, or left out there with `wideOnly`).
 */
function Step({ n, icon, title, hint, children, last = false, wideOnly = false }: { n: number; icon: ReactNode; title: string; hint: string; children: ReactNode; last?: boolean; wideOnly?: boolean }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5 ${last ? "" : "border-b border-line"}`}>
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
        {icon}
        <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border border-line bg-[var(--surface-1)] text-[0.6rem] font-medium tabular-nums text-muted">{n}</span>
      </span>
      <div className="min-w-[11rem] flex-1">
        <p className="text-sm">{title}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className={`ml-[3.125rem] shrink-0 sm:ml-0 ${wideOnly ? "hidden sm:flex" : "flex"}`}>{children}</div>
    </li>
  );
}

export interface InstallStepsProps {
  domain: string;
  /** The whole prompt, as copied. */
  prompt: string;
  /** The tags to paste by hand: the tracking tag, then the chosen add-ons. */
  tags: string;
  publicKey: string;
  modeLabel: string;
  view: InstallView;
  addons: Record<InstallAddon, boolean>;
  onAddon: (addon: InstallAddon, on: boolean) => void;
  /** Only the three steps, with a link to the full setup page (`moreHref`) for add-ons and adding it by hand. */
  compact?: boolean;
  moreHref?: string;
  /** Where to go once the first visit has arrived: step 3 then offers it as a button. */
  doneHref?: string;
}

/**
 * The Install section: copy a ready prompt, paste it into a coding agent, open the site and watch the live check turn
 * green. Add-ons are switches that change the prompt; the raw tags and key sit behind "Add it by hand instead".
 */
export function InstallSteps({ domain, prompt, tags, publicKey, modeLabel, view, addons, onAddon, compact = false, moreHref, doneHref }: InstallStepsProps) {
  const [preview, setPreview] = useState(false);
  const [byHand, setByHand] = useState(false);
  const live = view.tone === "good";
  return (
    <div className="mt-4 space-y-5">
      <div className="tray">
        <ol className="tray-body" aria-label="Install steps">
          <Step n={1} icon={<CopyIcon width={16} height={16} />} title="Copy the setup prompt" hint="It has your key and says where the script goes for your framework.">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreview((v) => !v)}
                aria-expanded={preview}
                aria-controls="install-prompt"
                title={preview ? "Hide the prompt" : "Read the prompt"}
                aria-label={preview ? "Hide the prompt" : "Read the prompt"}
                className={`btn btn-sm !px-2 ${preview ? "!text-ink" : ""}`}
              >
                <EyeIcon width={15} height={15} />
              </button>
              <CopyPrompt text={prompt} />
            </div>
          </Step>
          <Reveal open={preview}>
            <div id="install-prompt" className="border-b border-line bg-[var(--surface-2)] px-4 py-3">
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-[0.76rem] leading-relaxed text-muted [overflow-wrap:anywhere]">
                <code className="font-mono">{prompt}</code>
              </pre>
            </div>
          </Reveal>
          <Step n={2} icon={<TerminalIcon width={16} height={16} />} title="Paste it into your coding agent" hint="Claude Code, Codex, Cursor, Copilot, Windsurf or Gemini, opened in your project." wideOnly>
            <AgentStack />
          </Step>
          <Step n={3} icon={<PulseIcon width={16} height={16} />} title={live ? view.title : `Open ${domain}`} hint={live ? view.detail : "This turns green on the first visit. It updates by itself."} last>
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
            Web vitals, scroll depth, or adding it by hand
            <ArrowRightIcon width={14} height={14} />
          </Link>
        )
      ) : (
        <>

          <div>
            <h3 className="text-sm font-medium">
              Also measure <span className="font-normal text-muted">· added to the prompt, never counted toward your plan</span>
            </h3>
            <div className="tray mt-2">
              <div className="tray-body divide-y divide-[var(--border)]">
                {INSTALL_ADDONS.map((a) => (
                  <div key={a} className="flex items-center gap-3.5 px-4 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
                      {ADDON_INFO[a].icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{ADDON_INFO[a].title}</p>
                      <p className="text-xs text-muted">{ADDON_INFO[a].hint}</p>
                    </div>
                    <Switch checked={addons[a]} onChange={(on) => onAddon(a, on)} label={ADDON_INFO[a].title} />
                  </div>
                ))}
              </div>
            </div>
          </div>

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
  /** The public install guides, named at the end of the prompt. */
  docsUrl: string;
  /** Origins a Content Security Policy must allow, and origins events are accepted from: both named in the prompt. */
  hosts: { script: string; events: string };
  origins: readonly string[];
  initialStatus: InstallStatus | null;
  compact?: boolean;
  moreHref?: string;
  doneHref?: string;
}

/** The Install section with its state: chosen add-ons, the prompt they make, and the live first-event check. */
export function InstallPanel({ siteId, domain, snippet, publicKey, modeLabel, addonSrc, docsUrl, hosts, origins, initialStatus, compact, moreHref, doneHref }: InstallPanelProps) {
  const [addons, setAddons] = useState<Record<InstallAddon, boolean>>({ vitals: false, scroll: false });
  const { vitals, scroll } = addons;
  const prompt = useMemo(
    () =>
      agentInstallPrompt({
        domain,
        snippet,
        addons: INSTALL_ADDONS.filter((a) => ({ vitals, scroll })[a]).map((name) => ({ name, src: addonSrc[name] })),
        docsUrl,
        hosts,
        origins,
      }),
    [domain, snippet, docsUrl, hosts, origins, addonSrc, vitals, scroll],
  );
  const tags = [snippet, ...INSTALL_ADDONS.filter((a) => addons[a]).map((a) => addonTag(addonSrc[a]))].join("\n");
  const status = useInstallStatus(siteId, initialStatus);
  return (
    <InstallSteps
      domain={domain}
      prompt={prompt}
      tags={tags}
      publicKey={publicKey}
      modeLabel={modeLabel}
      view={installView(status, domain)}
      addons={addons}
      onAddon={(a, on) => setAddons((s) => ({ ...s, [a]: on }))}
      compact={compact}
      moreHref={moreHref}
      doneHref={doneHref}
    />
  );
}
