import type { ReactNode } from "react";
import { ASSISTANTS } from "@/lib/ai-search/assistants";
import type { PageRow, PageStatus, ProviderRow } from "@/lib/ai-search/report";
import { formatCount } from "@/lib/format";
import { brandForCompany, type BrandId } from "@/lib/icons/brands";
import { BrandMark } from "../brand-chip";
import { EmptyState } from "../card";
import { AssistantIcon, BotIcon, InboxIcon } from "../icons";

const ASSISTANT = new Map(ASSISTANTS.map((a) => [a.id, a]));

/** A company's logo, or the robot line icon when none is bundled. Never a letter. */
export function CompanyMark({ name, size = 16 }: { name: string; size?: number }) {
  const brand = brandForCompany(name) ?? ASSISTANTS.find((a) => a.provider === name)?.brand ?? null;
  return brand ? <BrandMark id={brand} size={size} /> : <BotIcon width={size} height={size} className="shrink-0 text-muted" />;
}

/** An assistant's logo, or the chat bubble line icon when none is bundled. */
export function AssistantMark({ id, size = 14 }: { id: string; size?: number }) {
  const brand: BrandId | null = ASSISTANT.get(id)?.brand ?? null;
  return brand ? <BrandMark id={brand} size={size} /> : <AssistantIcon width={size} height={size} className="shrink-0 text-muted" />;
}

export const assistantName = (id: string) => ASSISTANT.get(id)?.name ?? id;

/** Overlapping logos, like avatars: who reads or sends a page at a glance. */
function MarkStack({ children, label }: { children: ReactNode[]; label: string }) {
  if (children.length === 0) return <span className="text-muted">–</span>;
  return (
    <span className="inline-flex items-center" title={label} aria-label={label}>
      {children.map((c, i) => (
        <span key={i} className={`flex size-6 items-center justify-center rounded-full border border-line bg-surface-1 ${i > 0 ? "-ml-1.5" : ""}`}>
          {c}
        </span>
      ))}
    </span>
  );
}

function Meter({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  return (
    <span className="flex items-center gap-2 text-xs">
      <span className="w-14 shrink-0 text-muted">{label}</span>
      <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
        <span className="anim-bar absolute inset-y-0 left-0 rounded-full" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%`, background: color, animationTimingFunction: "var(--ease-spring)" }} />
      </span>
      <span className="tabular w-12 shrink-0 text-right font-medium">{formatCount(value)}</span>
    </span>
  );
}

/** Shown in place of crawl figures on a site whose server does not report AI crawlers: not a real zero. */
export const NOT_TRACKED = "Not tracked";
const NOT_TRACKED_HINT = "Your server does not report AI crawlers yet, so reads are not counted.";

/**
 * Each company: what its crawlers read (crawled and live) against the visitors its assistants sent. `crawls` false
 * (the server reports no crawlers) says the reads are not tracked instead of drawing them as zero.
 */
export function ProviderList({ rows, crawls = true }: { rows: ProviderRow[]; crawls?: boolean }) {
  if (rows.length === 0) return <EmptyState icon={<InboxIcon />} title="No AI activity in this period" />;
  const maxReads = Math.max(...rows.map((r) => r.crawled + r.live), 1);
  const maxVisits = Math.max(...rows.map((r) => r.visits), 1);
  return (
    <ul className="mt-4 divide-y divide-line">
      {rows.map((r, i) => (
        <li key={r.provider} className="anim-rise grid gap-3 py-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_minmax(0,1fr)] sm:items-center" style={{ ["--delay" as string]: `${i * 60}ms` }}>
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-surface-1">
              <CompanyMark name={r.provider} size={17} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{r.provider}</span>
              <span className="block truncate text-xs text-muted">{r.assistants.length > 0 ? `via ${r.assistants.map(assistantName).join(", ")}` : "Crawls only"}</span>
            </span>
          </span>
          {crawls ? (
            <span className="space-y-1">
              <Meter label="Crawled" value={r.crawled} max={maxReads} color="var(--tone-purple)" />
              <Meter label="Read live" value={r.live} max={maxReads} color="var(--tone-teal)" />
            </span>
          ) : (
            <span className="text-xs text-muted" title={NOT_TRACKED_HINT}>
              Reads {NOT_TRACKED.toLowerCase()}
            </span>
          )}
          <Meter label="Visits" value={r.visits} max={maxVisits} color="var(--accent)" />
        </li>
      ))}
    </ul>
  );
}

/** A short ranked list of pages with one figure each, for "Rising" and "Read but not linked". */
export function PageList({ rows, figure, empty }: { rows: PageRow[]; figure: (r: PageRow) => ReactNode; empty: string }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">{empty}</p>;
  return (
    <ol className="mt-3 space-y-1">
      {rows.map((r, i) => (
        <li key={r.path} className="anim-rise row-hover flex items-center gap-3 rounded-xl px-2 py-2" style={{ ["--delay" as string]: `${i * 60}ms` }}>
          <span className="tabular w-4 shrink-0 text-xs font-semibold text-muted">{i + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium" title={r.path}>
              {r.path}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              {(r.senders.length > 0 ? r.senders.map((s) => <AssistantMark key={s} id={s} size={12} />) : r.readers.slice(0, 4).map((p) => <CompanyMark key={p} name={p} size={12} />))}
            </span>
          </span>
          <span className="tabular shrink-0 text-sm font-semibold">{figure(r)}</span>
        </li>
      ))}
    </ol>
  );
}

const STATUS: Record<PageStatus, { label: string; className: string; hint: string }> = {
  cited: { label: "Read and cited", className: "bg-good/10 text-good", hint: "AI reads this page and sends visitors to it." },
  read: { label: "Read, no visits", className: "bg-warning/10 text-warning", hint: "AI reads this page but nobody arrived from an answer yet." },
  visited: { label: "Visits only", className: "bg-accent/10 text-accent", hint: "AI sends visitors, but no crawler report covers this page." },
};

/** Every page AI touched: who reads it, how often, and the visitors it got back. `crawls` as on ProviderList. */
export function AiPagesTable({ rows, crawls = true }: { rows: PageRow[]; crawls?: boolean }) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<InboxIcon />} title="No pages yet">
        Pages show up here once an AI crawler reads them or an assistant links to them.
      </EmptyState>
    );
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[760px]">
        <thead>
          <tr>
            <th className="text-left">Page</th>
            <th className="text-left">Read by</th>
            <th className="text-left">Sent by</th>
            <th className="text-right">Crawled</th>
            <th className="text-right">Read live</th>
            <th className="text-right">AI visits</th>
            <th className="text-right">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const change = r.visits - r.previousVisits;
            const s = STATUS[r.status];
            return (
              <tr key={r.path}>
                <td className="max-w-64 truncate font-medium" title={r.path}>
                  {r.path}
                </td>
                <td>
                  <MarkStack label={r.readers.join(", ")}>{r.readers.slice(0, 5).map((p) => <CompanyMark key={p} name={p} size={13} />)}</MarkStack>
                </td>
                <td>
                  <MarkStack label={r.senders.map(assistantName).join(", ")}>{r.senders.slice(0, 5).map((a) => <AssistantMark key={a} id={a} size={13} />)}</MarkStack>
                </td>
                <td className="tabular text-right text-muted" title={crawls ? undefined : NOT_TRACKED_HINT}>
                  {crawls ? formatCount(r.crawled) : "–"}
                </td>
                <td className="tabular text-right text-muted" title={crawls ? undefined : NOT_TRACKED_HINT}>
                  {crawls ? formatCount(r.live) : "–"}
                </td>
                <td className="tabular text-right font-medium">
                  {formatCount(r.visits)}
                  {change !== 0 && <span className={`ml-1.5 text-xs ${change > 0 ? "text-good" : "text-critical"}`}>{change > 0 ? `+${formatCount(change)}` : `−${formatCount(-change)}`}</span>}
                </td>
                <td className="text-right">
                  <span title={s.hint} className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.className}`}>
                    {s.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
