import type { ReactNode } from "react";
import { formatCount, formatRate, percentChange } from "@/lib/format";
import { aiShare, AI_DATA_SINCE, type SearchReport } from "@/lib/search-console/report";
import { aiComparison, dayLabel, pagePath } from "@/lib/search-console/view";
import { BrandMark } from "../brand-chip";
import { Delta } from "../kpi";
import { AssistantIcon, FileIcon } from "../icons";
import { displayRows } from "./rows";
import { SearchTable } from "./search-table";

export function Figure({ label, value, change }: { label: string; value: string; change?: number | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular mt-1 flex items-baseline gap-2 text-lg font-medium tracking-tight">
        {value}
        {change !== undefined && change !== null && <Delta change={change} />}
      </p>
    </div>
  );
}

function Side({ icon, title, caption, children, accent = false }: { icon: ReactNode; title: string; caption: string; children: ReactNode; accent?: boolean }) {
  return (
    <div className={`inset min-w-0 px-4 py-3.5 ${accent ? "ring-1 ring-accent/25" : ""}`}>
      <p className="flex items-center gap-2 text-sm font-medium">
        <span className={`flex size-6 items-center justify-center rounded-[7px] border ${accent ? "border-accent/25 bg-accent/10 text-accent" : "border-line bg-[var(--surface-1)]"} [&>svg]:size-[13px]`} aria-hidden>
          {icon}
        </span>
        {title}
      </p>
      <p className="mt-0.5 text-xs text-muted">{caption}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">{children}</div>
    </div>
  );
}

/**
 * Google's AI answers next to its regular results: how often each showed the site, how many people clicked, and
 * how much of the site's Google presence now sits inside AI Overviews and AI Mode. Then the pages AI answers show.
 */
export function AiAnswersCard({ report, siteUrl }: { report: SearchReport; siteUrl: (path: string) => string | null }) {
  const ai = report.ai!;
  const c = aiComparison(report);
  const share = aiShare(report);
  const pct = share === null ? 0 : Math.max(0, Math.min(100, share * 100));
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
          <span className="flex size-7 items-center justify-center rounded-[9px] border border-line bg-[var(--surface-2)]" aria-hidden>
            <AssistantIcon width={15} height={15} />
          </span>
          AI answers on Google
        </h2>
        <p className="text-xs text-muted">AI Overviews and AI Mode, counted together by Google</p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{c.sentence}</p>

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Times Google showed your site</span>
          <span className="tabular">{share === null ? "–" : `${formatRate(share)} inside AI answers`}</span>
        </div>
        <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full" style={{ background: "var(--bar-track)" }} role="img" aria-label={`${formatRate(share)} of impressions were inside AI answers`}>
          <span className="anim-bar absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Side icon={<BrandMark id="google" size={13} />} title="Regular results" caption="The blue links and everything else that is not an AI answer.">
          <Figure label="Impressions" value={formatCount(c.regular.impressions)} />
          <Figure label="Clicks" value={formatCount(c.regular.clicks)} />
          <Figure label="Click rate" value={formatRate(c.regular.ctr)} />
        </Side>
        <Side accent icon={<AssistantIcon />} title="AI Overviews and AI Mode" caption="Your page was a source in Google's AI answer.">
          <Figure label="Impressions" value={formatCount(ai.totals.impressions)} change={percentChange(ai.totals.impressions, ai.previous.impressions)} />
          <Figure label="Clicks" value={formatCount(ai.totals.clicks)} change={percentChange(ai.totals.clicks, ai.previous.clicks)} />
          <Figure label="Click rate" value={formatRate(ai.totals.ctr)} />
        </Side>
      </div>
      {ai.partial && <p className="mt-3 text-xs text-muted">Google has AI answer numbers from {dayLabel(AI_DATA_SINCE)}, 2026. Days before that count regular results only.</p>}

      <h3 className="mt-6 text-sm font-medium">Pages in AI answers</h3>
      <SearchTable
        rows={displayRows(ai.pages, { label: pagePath, open: (k) => (k.startsWith("http") ? k : siteUrl(k)) })}
        keyLabel="Page"
        keyIcon={<FileIcon />}
        positions={false}
        first={8}
        empty={{ title: "No page in an AI answer in this period", text: "Google did not show any of your pages as a source in AI Overviews or AI Mode. Try a longer date range." }}
      />
    </section>
  );
}
