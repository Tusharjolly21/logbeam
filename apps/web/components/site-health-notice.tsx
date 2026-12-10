import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/code-block";
import { BanIcon, CodeIcon, PulseIcon } from "@/components/icons";
import type { SiteHealthNotice } from "@/lib/site-health/notice";

const TONE: Record<SiteHealthNotice["tone"], { box: string; icon: string }> = {
  info: { box: "border-line bg-surface-1", icon: "text-muted" },
  warning: { box: "border-warning/40 bg-warning/10", icon: "text-warning" },
  critical: { box: "border-critical/40 bg-critical/10", icon: "text-critical" },
};

const ICON: Record<SiteHealthNotice["tone"], ReactNode> = {
  critical: <PulseIcon width={16} height={16} />,
  warning: <BanIcon width={16} height={16} />,
  info: <CodeIcon width={16} height={16} />,
};

/** The notice itself, separate from the read so every state can be shown and tested on its own. */
export function SiteHealthNoticeView({ notice, closeButton }: { notice: SiteHealthNotice; closeButton?: ReactNode }) {
  const tone = TONE[notice.tone];
  return (
    <div role={notice.tone === "critical" ? "alert" : "status"} className={`mb-4 rounded-2xl border px-4 py-3 text-sm ${tone.box}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 grow basis-64 gap-3">
          <span className={`mt-0.5 shrink-0 ${tone.icon}`} aria-hidden>
            {ICON[notice.tone]}
          </span>
          <div className="min-w-0">
            <p className="font-medium">{notice.title}</p>
            <p className="text-muted">{notice.body}</p>
            <p className="mt-1 text-muted">{notice.fix}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:pl-7">
          <Link href={notice.action.href} className={`btn btn-sm ${notice.tone === "info" ? "" : "btn-primary"}`}>
            {notice.action.label}
          </Link>
          {closeButton}
        </div>
      </div>
      {notice.tone === "info" && (
        <div className="mt-3">
          <CodeBlock label="Your LogBeam tag" text={notice.tag} copyLabel="Copy tag" />
        </div>
      )}
    </div>
  );
}
