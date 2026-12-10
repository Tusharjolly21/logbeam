import Link from "next/link";
import { formatCount, formatRate, percentChange } from "@/lib/format";
import type { GoogleAiState } from "@/lib/search-console/load";
import { AI_DATA_SINCE } from "@/lib/search-console/report";
import { aiComparison, dayLabel } from "@/lib/search-console/view";
import { BrandMark } from "../brand-chip";
import { Figure } from "./ai-answers-card";

const PROMPTS: Record<Exclude<GoogleAiState["kind"], "ready">, { text: string; link: string }> = {
  not_connected: { text: "See how often Google's AI Overviews and AI Mode show your site.", link: "Connect Search Console" },
  pick: { text: "Google is connected. Choose the Search Console property for this site to see its AI answers.", link: "Choose property" },
  broken: { text: "Google Search Console needs reconnecting before its AI answers show here.", link: "Reconnect" },
};

function Title() {
  return (
    <h2 className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
      <span className="flex size-7 items-center justify-center rounded-[9px] border border-line bg-[var(--surface-2)]" aria-hidden>
        <BrandMark id="google" size={15} />
      </span>
      Google&apos;s AI answers
    </h2>
  );
}

/**
 * Google's AI Overviews and AI Mode on the AI search page, from Search Console: how often they showed the site, the
 * clicks they sent, and their share of the site's Google impressions. Without a connection, one quiet line that
 * offers it: the rest of the page works without Google.
 */
export function GoogleAiCard({ state, searchHref, settingsHref, canEdit }: { state: GoogleAiState; searchHref: string; settingsHref: string; canEdit: boolean }) {
  if (state.kind !== "ready") {
    const p = PROMPTS[state.kind];
    return (
      <section className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
        <p className="flex min-w-0 items-center gap-3 text-sm">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[9px] border border-line bg-[var(--surface-2)]" aria-hidden>
            <BrandMark id="google" size={15} />
          </span>
          <span className="min-w-0 text-muted">
            <span className="font-medium text-[var(--text-primary)]">Google&apos;s AI answers.</span> {p.text}
          </span>
        </p>
        {canEdit && (
          <Link href={settingsHref} className="btn btn-sm shrink-0">
            {p.link}
          </Link>
        )}
      </section>
    );
  }

  const s = state.summary;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <Title />
        <Link href={searchHref} className="text-xs font-medium text-accent hover:underline">
          Open Google search
        </Link>
      </div>
      {s === null ? (
        <p className="mt-2 text-sm text-muted">Google has AI answer numbers from {dayLabel(AI_DATA_SINCE)}, 2026. Pick a period after that to see them.</p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted">{aiComparison({ all: { totals: s.all }, ai: { totals: s.ai } }).sentence}</p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Figure label="Shown in AI answers" value={formatCount(s.ai.impressions)} change={percentChange(s.ai.impressions, s.previousAi.impressions)} />
            <Figure label="Clicks from them" value={formatCount(s.ai.clicks)} change={percentChange(s.ai.clicks, s.previousAi.clicks)} />
            <Figure label="Share of Google views" value={s.all.impressions > 0 ? formatRate(s.ai.impressions / s.all.impressions) : "–"} />
          </div>
          <p className="mt-3 text-xs text-muted">
            AI Overviews and AI Mode, from Google Search Console.{s.partial ? ` Counted from ${dayLabel(AI_DATA_SINCE)}, 2026, when Google started.` : ""} Google is about two days behind.
          </p>
        </>
      )}
    </section>
  );
}
