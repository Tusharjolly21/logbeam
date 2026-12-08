import { Globe } from "@/components/globe";
import { ExternalIcon, PeopleIcon, ShieldIcon } from "@/components/icons";
import { SiteIcon } from "@/components/site-icon";
import { countryName } from "@/lib/dashboard/labels";
import { formatCount } from "@/lib/format";

export interface ShareHeroProps {
  name: string;
  domain: string;
  /** Visitors in the chosen range, when the owner shows the chart. */
  visitors: number | null;
  rangeLabel: string;
  /** Countries and their visitors, when the owner shows countries: drawn as the turning globe. */
  countries: { country: string; visitors: number }[] | null;
}

/**
 * The top of a public dashboard: the site's own icon, name and address, what the page is, and the app's dotted
 * globe turning with a pin on each country its visitors came from.
 */
export function ShareHero({ name, domain, visitors, rangeLabel, countries }: ShareHeroProps) {
  const pins = countries?.filter((c) => /^[A-Z]{2}$/i.test(c.country) && c.visitors > 0).map((c) => ({ country: c.country, weight: c.visitors })) ?? [];
  const top = pins.slice(0, 3).map((p) => countryName(p.country.toUpperCase()));
  return (
    <section className="tray anim-rise">
      <div className="tray-body relative flex items-center justify-between gap-6 overflow-hidden px-6 py-7 sm:px-8">
        <div className="relative z-10 min-w-0">
          <SiteIcon domain={domain} size={56} />
          <h1 className="mt-4 truncate text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{name}</h1>
          <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 rounded text-sm text-muted transition-colors hover:text-[var(--text-primary)]">
            {domain}
            <ExternalIcon width={12} height={12} />
          </a>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="chip">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="live-ping absolute inline-flex h-full w-full rounded-full bg-[var(--good)]" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--good)]" />
              </span>
              Live numbers
            </span>
            {visitors !== null && (
              <span className="chip">
                <PeopleIcon width={13} height={13} />
                {formatCount(visitors)} visitors · {rangeLabel.toLowerCase()}
              </span>
            )}
            <span className="chip">
              <ShieldIcon width={13} height={13} />
              No cookies
            </span>
          </div>
        </div>
        {pins.length > 0 && (
          <div className="pointer-events-auto -my-16 -mr-10 hidden w-[19rem] shrink-0 md:block">
            <Globe pins={pins} label={`Globe of this site's visitors, most from ${top.join(", ")}.`} />
          </div>
        )}
      </div>
    </section>
  );
}
