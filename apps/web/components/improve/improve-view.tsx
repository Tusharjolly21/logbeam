import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import type { SearchParams } from "@/lib/dashboard/href";
import type { Check, CheckArea, CheckState } from "@/lib/improve/checks";
import type { Improve } from "@/lib/improve/load";
import { MAX_PER_SECTION, type SectionTips } from "@/lib/improve/pick";
import { CHECK_NAMES, checkLine, count, SECTION_WORDS } from "@/lib/improve/text";
import type { TipSection } from "@/lib/improve/types";
import { tipCard, type TipCard, type TipMark } from "@/lib/improve/view";
import { RowTile, StatusPill, type StatusTone } from "../settings/settings-ui";
import { dimensionMark } from "../dimension-mark";
import {
  AlertIcon,
  ArrowRightIcon,
  BagIcon,
  BoltIcon,
  BounceIcon,
  BrokenLinkIcon,
  CheckIcon,
  ChevronDownIcon,
  CoinIcon,
  EnterIcon,
  FormIcon,
  FunnelIcon,
  GlobeIcon,
  MonitorIcon,
  PhoneIcon,
  RageClickIcon,
  WrenchIcon,
} from "../icons";

type Glyph = ComponentType<SVGProps<SVGSVGElement>>;

const MARK_ICONS: Record<Extract<TipMark, { kind: "icon" }>["icon"], Glyph> = {
  broken_page: BrokenLinkIcon,
  rage_click: RageClickIcon,
  form_left: FormIcon,
  slow_page: BoltIcon,
  landing_bounce: EnterIcon,
  mobile: PhoneIcon,
  desktop: MonitorIcon,
  funnel_leak: FunnelIcon,
};

const SECTION_ICONS: Record<TipSection, Glyph> = { fix: AlertIcon, keep: BounceIcon, grow: CoinIcon };

const CHECK_ICONS: Record<CheckArea, Glyph> = { problems: AlertIcon, speed: BoltIcon, landing: EnterIcon, devices: PhoneIcon, funnels: FunnelIcon, buyers: BagIcon };

const STATE_PILL: Record<CheckState, { tone: StatusTone; label: string }> = {
  found: { tone: "busy", label: "To improve" },
  clear: { tone: "good", label: "Looks fine" },
  thin: { tone: "waiting", label: "Not enough data" },
  off: { tone: "off", label: "Not set up" },
  failed: { tone: "bad", label: "Couldn't check" },
};

/** A source's logo when it has one, else the kind's line icon on a tile. Never a letter. */
function Mark({ mark, remote }: { mark: TipMark; remote: boolean }) {
  if (mark.kind === "source") {
    const own = dimensionMark("source", mark.key, { remote });
    return <RowTile>{own ?? <GlobeIcon />}</RowTile>;
  }
  const Icon = MARK_ICONS[mark.icon];
  return (
    <RowTile>
      <Icon />
    </RowTile>
  );
}

function TipRow({ card, remote, index }: { card: TipCard; remote: boolean; index: number }) {
  return (
    <li className="anim-rise min-w-0" style={{ ["--delay" as string]: `${60 + index * 50}ms` }}>
      {/* Phone: tile, then text, figure and link in one column. From sm up: text and link, figure at the end. */}
      <Link href={card.href} className="group grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 p-4 transition-colors hover:bg-[var(--surface-2)] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-3.5 sm:px-4 sm:py-3.5">
        <span className="col-start-1 row-span-3 row-start-1 flex sm:row-span-2">
          <Mark mark={card.mark} remote={remote} />
        </span>
        <span className="col-start-2 row-start-1 min-w-0">
          <span className="block text-[0.9375rem] font-medium leading-snug [overflow-wrap:anywhere] sm:text-sm">{card.title}</span>
          <span className="mt-1 block text-sm leading-relaxed text-ink/85 [overflow-wrap:anywhere]">{card.sentence}</span>
          <span className="mt-1 block text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{card.detail}</span>
        </span>
        <span className="col-start-2 row-start-2 mt-2.5 flex items-baseline gap-1.5 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:flex-col sm:items-end sm:gap-0.5 sm:pl-2 sm:text-right">
          <span className="tabular text-lg font-medium leading-none tracking-tight">{card.figure}</span>
          <span className="whitespace-nowrap text-xs text-muted">{card.figureLabel}</span>
        </span>
        <span className="col-start-2 row-start-3 mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent opacity-80 transition-opacity group-hover:opacity-100 sm:row-start-2">
          {card.action}
          <ArrowRightIcon width={12} height={12} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

function Section({ section, siteId, params, remote }: { section: SectionTips; siteId: string; params: SearchParams; remote: boolean }) {
  const words = SECTION_WORDS[section.section];
  const Icon = SECTION_ICONS[section.section];
  const cards = section.tips.map((t) => tipCard(t, siteId, params));
  const shown = cards.slice(0, MAX_PER_SECTION);
  const more = cards.slice(MAX_PER_SECTION);
  return (
    <section aria-labelledby={`improve-${section.section}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={`improve-${section.section}`} className="flex items-center gap-2 text-sm font-medium">
          <Icon className="text-muted" />
          {words.title}
          <span className="tabular rounded-full border border-line bg-[var(--surface-2)] px-1.5 text-xs font-normal text-muted">{count(cards.length)}</span>
        </h2>
        <p className="text-xs text-muted">{words.about}</p>
      </div>
      <div className="tray mt-2">
        <ol className="tray-body divide-y divide-[var(--border)]">
          {shown.map((c, i) => (
            <TipRow key={c.id} card={c} remote={remote} index={i} />
          ))}
        </ol>
        {more.length > 0 && (
          <details className="group/more">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
              <ChevronDownIcon width={13} height={13} className="transition-transform group-open/more:rotate-180" />
              <span className="group-open/more:hidden">Show {count(more.length)} more</span>
              <span className="hidden group-open/more:inline">Show fewer</span>
            </summary>
            <ol className="tray-body divide-y divide-[var(--border)]">
              {more.map((c, i) => (
                <TipRow key={c.id} card={c} remote={remote} index={i} />
              ))}
            </ol>
          </details>
        )}
      </div>
    </section>
  );
}

/** Where a "not set up" check leads, when the viewer can set it up. */
function checkLink(c: Check, siteId: string, canEdit: boolean): { href: string; label: string } | null {
  const base = `/dashboard/${siteId}`;
  if (c.why === "never_sent" && canEdit) return { href: `${base}/settings/install`, label: "Set up" };
  if (c.why === "no_funnels" && canEdit) return { href: `${base}/funnels`, label: "Add a funnel" };
  return null;
}

function CheckRow({ check, siteId, canEdit }: { check: Check; siteId: string; canEdit: boolean }) {
  const Icon = CHECK_ICONS[check.area];
  const pill = STATE_PILL[check.state];
  const link = checkLink(check, siteId, canEdit);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-3.5">
      <span className="row-span-2 flex self-start sm:row-span-1 sm:self-center">
        <RowTile>
          <Icon />
        </RowTile>
      </span>
      <span className="min-w-0">
        <span className="block text-sm">{CHECK_NAMES[check.area]}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">
          {checkLine(check)}
          {link && (
            <>
              {" "}
              <Link href={link.href} className="font-medium text-accent hover:underline">
                {link.label}
              </Link>
            </>
          )}
        </span>
      </span>
      <span className="col-start-2 mt-2 flex sm:col-start-3 sm:row-start-1 sm:mt-0">
        <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
      </span>
    </li>
  );
}

/** The summary at the top: how many things to improve, and what they come from. */
function Summary({ improve, period }: { improve: Improve; period: string }) {
  const total = improve.sections.reduce((n, s) => n + s.tips.length, 0);
  if (total === 0 && improve.visitors === 0) {
    return (
      <section className="card flex items-center gap-4 p-5">
        <RowTile size="lg">
          <WrenchIcon />
        </RowTile>
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold tracking-tight">No visitors {period}</h2>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">Tips show up here once visitors come in. Try a longer date range.</p>
        </div>
      </section>
    );
  }
  const title = total === 0 ? "Nothing to fix first right now" : `${count(total)} ${total === 1 ? "thing" : "things"} to improve`;
  return (
    <section className="card flex items-start gap-x-4 p-5 sm:items-center">
      <RowTile size="lg">{total === 0 ? <CheckIcon /> : <WrenchIcon />}</RowTile>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-muted">
          From {count(improve.visitors)} {improve.visitors === 1 ? "visitor" : "visitors"} {period}. A tip only shows when there is enough data to back it, and when a gap is too big to be chance.
        </p>
      </div>
    </section>
  );
}

/** The rules in plain words, folded away under the checks. */
function HowItWorks() {
  return (
    <details className="group/how text-xs leading-relaxed text-muted">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon width={13} height={13} className="transition-transform group-open/how:rotate-180" />
        How tips are picked
      </summary>
      <ul className="mt-2 max-w-2xl list-disc space-y-1 pl-5">
        <li>Every tip comes from this site&apos;s own numbers in the period you picked, by fixed rules. No AI writes them, and nothing is guessed.</li>
        <li>Broken pages need 3 visits, rage clicks 3 bursts from 2 or more visitors, forms 10 starts with a quarter or more left.</li>
        <li>Slow pages need 20 measured page loads, with a quarter or more rated poor by Google&apos;s own lines.</li>
        <li>Landing pages need 50 sessions and a bounce rate 15 points above the rest of the site. Phones and computers need 100 sessions each and a 10 point gap.</li>
        <li>Buyer sources need 10 buyers in the period, and a share of buyers at least twice (or at most a third of) the share of visitors.</li>
        <li>Every comparison must pass a significance test at 99% confidence, made stricter for each extra page or source tried, so a lucky streak does not become a tip.</li>
        <li>Each tip links to the report that shows the same numbers.</li>
      </ul>
    </details>
  );
}

/**
 * The "What to improve" page body: the summary, the tips by section (fix, keep, grow), then what was checked and how.
 * Server-rendered; the only interactive parts are native disclosure widgets.
 */
export function ImproveView({
  improve,
  siteId,
  params,
  period,
  remote,
  canEdit,
}: {
  improve: Improve;
  siteId: string;
  /** The page's query: tip links keep its date range. */
  params: SearchParams;
  /** "in the last 30 days". */
  period: string;
  remote: boolean;
  canEdit: boolean;
}): ReactNode {
  return (
    <div className="space-y-6">
      <Summary improve={improve} period={period} />
      {improve.sections.map((s) => (
        <Section key={s.section} section={s} siteId={siteId} params={params} remote={remote} />
      ))}
      <section aria-labelledby="improve-checked">
        <h2 id="improve-checked" className="flex items-center gap-2 text-sm font-medium">
          <CheckIcon className="text-muted" />
          What LogBeam checked
        </h2>
        <div className="tray mt-2">
          <ul className="tray-body divide-y divide-[var(--border)]">
            {improve.checks.map((c) => (
              <CheckRow key={c.area} check={c} siteId={siteId} canEdit={canEdit} />
            ))}
          </ul>
        </div>
        <div className="mt-3">
          <HowItWorks />
        </div>
      </section>
    </div>
  );
}
