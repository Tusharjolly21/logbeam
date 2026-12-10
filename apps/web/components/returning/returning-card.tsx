import Link from "next/link";
import type { ReactNode } from "react";
import { Card, EmptyState } from "@/components/card";
import { BarTrack } from "@/components/bar-track";
import { ArrowRightIcon, InboxIcon, NewPersonIcon, PersonIcon, ReturnIcon } from "@/components/icons";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { returningCardState, type ReturningRow } from "@/lib/dashboard/returning";
import { formatCount, formatRate } from "@/lib/format";
import { barPercent } from "@/lib/ui/bar";
import { filterKey, VISITOR, type Filter } from "@/lib/stats/filters";
import type { ReturningSplit, VisitorKind } from "@/lib/stats/returning";
import { RememberVisitors } from "./remember-visitors";

const LABEL: Record<VisitorKind, string> = { returning: "Returning visitors", new: "New visitors" };
const ICON: Record<VisitorKind, ReactNode> = { returning: <ReturnIcon className="shrink-0 text-muted" />, new: <NewPersonIcon className="shrink-0 text-muted" /> };
const TITLE: Record<VisitorKind, string> = {
  returning: "People who had been on your site on an earlier day",
  new: "People on their first day on your site",
};

export interface ReturningCardProps {
  split: ReturningSplit;
  /** The site's mode: "private" visitors get a new id every day, "product" ones keep theirs. */
  mode: string;
  siteId: string;
  /** Owners, admins and members may turn remembering on; viewers are told who can. */
  canEdit: boolean;
  installHref: string;
  /** The Returning page: week-by-week retention. */
  weeklyHref: string;
  filters: readonly Filter[];
  params: SearchParams;
  basePath: string;
  share?: ReactNode;
}

/**
 * New vs returning on the overview: how many visits were by people who had been here before, with each kind a link
 * that filters the whole overview to it. Says plainly when the site cannot tell (Private mode) instead of showing
 * everyone as new.
 */
export function ReturningCard({ split, mode, siteId, canEdit, installHref, weeklyHref, filters, params, basePath, share }: ReturningCardProps) {
  const state = returningCardState(split, mode);
  return (
    <Card title="New vs returning" icon={<ReturnIcon />} action={share} hint={state.kind === "data" ? "A visitor is returning when they had been on your site on an earlier day." : undefined}>
      {state.kind === "data" && (
        <>
          <p className="mt-3 flex items-baseline gap-2">
            <span className="tabular font-display text-3xl font-medium tracking-tight">{formatRate(state.share)}</span>
            <span className="text-sm text-muted">of visitors had been here before</span>
          </p>
          <Rows rows={state.rows} filters={filters} params={params} basePath={basePath} />
          {state.unknown > 0 && (
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {formatCount(state.unknown)} more {state.unknown === 1 ? "visit" : "visits"} came in without a remembered visitor, so {state.unknown === 1 ? "it isn’t" : "they aren’t"} in these numbers.
              {mode !== "product" && " This site is in Private mode, which gives everyone a new id every day."}
            </p>
          )}
          <div className="mt-3 flex justify-end">
            <Link href={weeklyHref} className="btn btn-sm gap-1.5 text-muted">
              Week by week
              <ArrowRightIcon />
            </Link>
          </div>
        </>
      )}
      {state.kind === "private" && (
        <EmptyState icon={<ReturnIcon />} title="Can’t tell who came back yet" action={<RememberVisitors siteId={siteId} canEdit={canEdit} installHref={installHref} />}>
          This site is in Private mode, which gives each visitor a new id every day, so someone who comes back looks new. Turn on remembering to keep an anonymous id in each visitor’s browser.
        </EmptyState>
      )}
      {state.kind === "waiting" && (
        <EmptyState
          icon={<ReturnIcon />}
          title="Waiting for remembered visitors"
          action={
            <Link href={installHref} className="btn btn-sm">
              Check the tag
            </Link>
          }
        >
          Remembering is on, but none of the {formatCount(state.unknown)} visits in this period came with a remembered visitor. Your tag needs{" "}
          <code className="text-ink">data-mode=&quot;product&quot;</code>.
        </EmptyState>
      )}
      {state.kind === "empty" && (
        <EmptyState icon={<InboxIcon />} title="No visits in this period">
          Try a longer date range.
        </EmptyState>
      )}
    </Card>
  );
}

/** Returning and new as bar rows; each one filters the overview to it, and clicking the active one clears it. */
function Rows({ rows, filters, params, basePath }: { rows: ReturningRow[]; filters: readonly Filter[]; params: SearchParams; basePath: string }) {
  const active = filters.find((f) => f.dimension === VISITOR && (f.op ?? "is") === "is")?.value;
  const max = Math.max(1, ...rows.map((r) => r.visits));
  return (
    <table className="mt-3 w-full table-fixed text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">
            <span className="sr-only">Kind of visitor</span>
          </th>
          <th className="w-[4.5rem] pb-2 text-right font-medium sm:w-24">
            <span className="inline-flex w-full items-center justify-end gap-1.5 [&>svg]:size-[13px]">
              <PersonIcon />
              Visitors
            </span>
          </th>
          <th className="w-14 pb-2 text-right font-medium sm:w-20">Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const on = active === r.kind;
          const key = filterKey({ dimension: VISITOR, value: r.kind });
          const href = hrefWith(basePath, params, { [key]: on ? null : r.kind, [filterKey({ dimension: VISITOR, op: "is_not", value: r.kind })]: null });
          return (
            <tr key={r.kind} className="group">
              <td className="py-[3px] pr-3">
                <div className="relative h-8">
                  <BarTrack percent={barPercent(r.visits, max)} />
                  <div className="relative flex h-8 items-center gap-2 px-2.5">
                    {ICON[r.kind]}
                    <Link
                      href={href}
                      scroll={false}
                      aria-current={on ? "true" : undefined}
                      title={on ? "Show everyone again" : `${TITLE[r.kind]}. Click to see only them.`}
                      className={`block min-w-0 truncate hover:underline ${on ? "font-medium" : ""}`}
                    >
                      {LABEL[r.kind]}
                    </Link>
                  </div>
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(r.visits)}</td>
              <td className="tabular text-right text-muted">{formatRate(r.share)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
