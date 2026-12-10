import Link from "next/link";
import type { ReactNode } from "react";
import type { Highlights } from "@/lib/highlights/load";
import { highlightsTitle, type PeriodWords } from "@/lib/highlights/text";
import { highlightCard, type HighlightCard, type HighlightMark } from "@/lib/highlights/view";
import type { SearchParams } from "@/lib/dashboard/href";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { trackingSinceLabel } from "@/lib/insights/period";
import { dimensionMark } from "./dimension-mark";
import { ArrowDownIcon, ArrowRightIcon, ArrowUpIcon, BagIcon, BrokenLinkIcon, CheckIcon, ClockIcon, FileIcon, FlagIcon, GlobeIcon, RageClickIcon, SparkleIcon } from "./icons";
import { IconTile } from "./icon-tile";

const GLYPHS = { page: FileIcon, country: FlagIcon, buyers: BagIcon, broken_page: BrokenLinkIcon, rage_click: RageClickIcon } as const;

/** A source's logo or favicon when it has one; otherwise the kind's own line icon, never a letter. */
function Mark({ mark, remote }: { mark: HighlightMark; remote: boolean }) {
  if (mark.kind === "source") {
    const own = dimensionMark("source", mark.key, { remote });
    if (own) return <span className="flex size-7 shrink-0 items-center justify-center">{own}</span>;
  }
  const Glyph = mark.kind === "icon" ? GLYPHS[mark.icon] : GlobeIcon;
  return (
    <IconTile size="sm">
      <Glyph />
    </IconTile>
  );
}

function Figure({ card }: { card: HighlightCard }) {
  if (!card.figure) return null;
  const Arrow = card.trend === "up" ? ArrowUpIcon : card.trend === "down" ? ArrowDownIcon : null;
  return (
    <span className="tabular inline-flex items-center gap-1 text-sm font-medium text-ink/85">
      {Arrow && <Arrow width={13} height={13} className="text-muted" aria-hidden />}
      {card.figure}
    </span>
  );
}

function Line({ card, remote, index }: { card: HighlightCard; remote: boolean; index: number }) {
  return (
    <li className="anim-rise min-w-0" style={{ ["--delay" as string]: `${80 + index * 70}ms` }}>
      <Link href={card.href} className="tray group flex h-full flex-col transition-transform duration-200 [transition-timing-function:var(--ease-spring)] hover:-translate-y-0.5 motion-reduce:transform-none">
        <span className="flex h-7 items-center justify-between gap-2 px-3 pb-0.5 text-xs font-medium text-muted">
          {card.label}
          <Figure card={card} />
        </span>
        <span className="tray-body flex flex-1 flex-col gap-1.5 px-3.5 py-3">
          <span className="flex min-w-0 items-start gap-2.5">
            <Mark mark={card.mark} remote={remote} />
            <span className="min-w-0">
              <span className="block text-sm font-medium leading-snug [overflow-wrap:anywhere]">{card.sentence}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{card.detail}</span>
            </span>
          </span>
          <span className="mt-auto inline-flex items-center gap-1 pl-[2.375rem] pt-1.5 text-xs font-medium text-accent opacity-80 transition-opacity group-hover:opacity-100">
            {card.action}
            <ArrowRightIcon width={12} height={12} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The quiet state: one icon and a plain sentence, no zeros and no setup steps. */
function Quiet({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-2.5 text-sm leading-relaxed text-muted">
      <IconTile size="sm">{icon}</IconTile>
      <span className="pt-1">{children}</span>
    </p>
  );
}

/**
 * "3 things to know this week" at the top of the overview: up to three facts picked by lib/highlights, each a link to
 * its evidence. Honest when there is nothing: "Nothing unusual", or, before a whole period before this one has been
 * counted, that there is nothing to compare with yet (never a rise "from none"). Renders nothing for a site with no
 * visitors in either period, where the overview already says so.
 */
export function ThingsToKnow({
  highlights,
  words,
  comparedWith,
  siteId,
  params,
  trackingSince,
  timeZone,
}: {
  highlights: Highlights;
  words: PeriodWords;
  /** "Compared with Nov 26 – Dec 2, 2026". */
  comparedWith: string;
  siteId: string;
  params: SearchParams;
  /** The site's first counted visit. */
  trackingSince: Date;
  /** The viewer's clock (lib/viewer-clock), for when counting started. */
  timeZone: string;
}) {
  const { items, comparable, visitors } = highlights;
  if (items.length === 0 && visitors.current === 0 && visitors.previous === 0) return null;
  const remote = remoteIconsEnabled();
  const cards = items.map((h) => highlightCard(h, { siteId, params, words }));
  const title = items.length === 0 && !comparable ? "Nothing to compare with yet" : highlightsTitle(items.length, words);
  const since = `LogBeam started counting this site on ${trackingSinceLabel(trackingSince, timeZone)}`;
  const cols = cards.length >= 3 ? "lg:grid-cols-3" : cards.length === 2 ? "md:grid-cols-2" : "";

  return (
    <section aria-labelledby="things-title" className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="things-title" className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
          <IconTile size="sm">
            <SparkleIcon />
          </IconTile>
          {title}
        </h2>
        {comparable && <p className="text-xs text-muted">{comparedWith}</p>}
      </div>

      {cards.length > 0 ? (
        <>
          <ol className={`mt-4 grid gap-3 ${cols}`} aria-label="Things to know">
            {cards.map((c, i) => (
              <Line key={c.id} card={c} remote={remote} index={i} />
            ))}
          </ol>
          {!comparable && <p className="mt-3 text-xs text-muted">{since}, so changes against {words.previous} are left out until there is a full period before this one to compare with.</p>}
        </>
      ) : comparable ? (
        <Quiet icon={<CheckIcon />}>No source, page or country moved much against the rest of your traffic.</Quiet>
      ) : (
        <Quiet icon={<ClockIcon />}>{since}. New sources, countries and big changes show up here once there is a full period before this one to compare with.</Quiet>
      )}
    </section>
  );
}
