import Link from "next/link";
import type { CardView } from "@/lib/all-sites/view";
import { rowMark } from "@/lib/dashboard/marks";
import { formatCount } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { rowIcon } from "@/lib/icons/resolve";
import { Delta } from "../kpi";
import { MarkTile } from "../mark-tile";
import { Sparkline } from "./sparkline";

/** A site's favicon (or a bundled logo, or a letter tile), the same way a referring site is shown. */
function SiteMark({ domain }: { domain: string }) {
  return <MarkTile mark={rowMark("source", domain)} icon={rowIcon("source", domain, { remote: remoteIconsEnabled() })} />;
}

function Title({ name, domain }: { name: string; domain: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <SiteMark domain={domain} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        {name !== domain && <span className="block truncate text-xs text-muted">{domain}</span>}
      </span>
    </span>
  );
}

function Unavailable() {
  return <span className="text-xs text-muted">Numbers could not be loaded</span>;
}

/** `href` keeps the chosen range when opening the site. */
export function SiteCardTile({ view, href }: { view: CardView; href: string }) {
  const { card, change } = view;
  return (
    <li>
      <Link href={href} className="card group flex h-full flex-col gap-4 p-4 transition-shadow hover:shadow-[var(--shadow-pop)] focus-visible:shadow-[var(--shadow-pop)]">
        <Title name={card.site.name} domain={card.site.domain} />
        {card.ok ? (
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="tabular font-display text-[1.5rem] font-semibold leading-none tracking-tight">{formatCount(card.summary.visitors)}</div>
              <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
                <span>visitors</span>
                {change !== null && <Delta change={change} />}
              </div>
            </div>
            <Sparkline values={card.trend} />
          </div>
        ) : (
          <Unavailable />
        )}
      </Link>
    </li>
  );
}

export function SiteCardRow({ view, href }: { view: CardView; href: string }) {
  const { card, change } = view;
  return (
    <li>
      <Link href={href} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-0 sm:grid-cols-[minmax(0,1fr)_120px_6rem_6rem_4.5rem]">
        <Title name={card.site.name} domain={card.site.domain} />
        {card.ok ? (
          <>
            <Sparkline values={card.trend} width={120} height={28} className="hidden sm:block" />
            <span className="tabular hidden text-right text-sm text-muted sm:block">{formatCount(card.summary.pageviews)}</span>
            <span className="tabular text-right text-sm font-medium">{formatCount(card.summary.visitors)}</span>
            <span className="hidden text-right sm:block">{change !== null ? <Delta change={change} /> : <span className="text-xs text-muted">–</span>}</span>
          </>
        ) : (
          <span className="text-right sm:col-span-4">
            <Unavailable />
          </span>
        )}
      </Link>
    </li>
  );
}
