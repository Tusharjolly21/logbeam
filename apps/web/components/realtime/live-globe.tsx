"use client";

import { useMemo } from "react";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount } from "@/lib/format";
import type { ActiveCountry, LiveEvent } from "@/lib/realtime/types";
import { Globe } from "../globe";
import { GlobeIcon } from "../icons";
import { SectionTitle } from "../section-title";

/** Countries listed under the globe. The globe itself pins every one. */
const LISTED = 5;

/**
 * Where active visitors are right now: a turning globe with a pin per country, and the top
 * countries under it. A country flashes when a new event arrives from it.
 */
export function LiveGlobe({ countries, feed, fresh }: { countries: ActiveCountry[]; feed: LiveEvent[]; fresh: Set<string> }) {
  const pins = useMemo(() => countries.map((c) => ({ country: c.country, weight: c.visitors })), [countries]);
  const flash = useMemo(() => new Set(feed.filter((e) => fresh.has(e.id) && e.country).map((e) => e.country)), [feed, fresh]);
  const total = countries.reduce((n, c) => n + c.visitors, 0);
  return (
    <section className="card p-5">
      <SectionTitle icon={<GlobeIcon />} tone="teal">
        Where they are
      </SectionTitle>
      <div className="mx-auto mt-4 w-full max-w-[18rem]">
        <Globe pins={pins} flash={flash} label={globeLabel(countries)} />
      </div>
      {countries.length === 0 ? (
        <p className="mt-4 text-center text-sm text-muted">Visitors appear on the globe as they arrive.</p>
      ) : (
        <ul className="mt-4 space-y-1.5 text-sm">
          {countries.slice(0, LISTED).map((c) => (
            <li key={c.country} className="flex items-center gap-2.5">
              <span aria-hidden className="text-base leading-none">
                {countryFlag(c.country)}
              </span>
              <span className="min-w-0 flex-1 truncate">{countryName(c.country)}</span>
              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-line" aria-hidden>
                <span className="block h-full rounded-full bg-[var(--tone-teal)]" style={{ width: `${(c.visitors / Math.max(1, total)) * 100}%` }} />
              </span>
              <span className="tabular w-8 text-right font-medium">{formatCount(c.visitors)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The globe in words, for screen readers. */
export function globeLabel(countries: readonly ActiveCountry[]): string {
  if (countries.length === 0) return "Globe of active visitors. Nobody is on the site right now.";
  const top = countries.slice(0, 3).map((c) => `${countryName(c.country)} ${formatCount(c.visitors)}`);
  const more = countries.length > 3 ? `, and ${countries.length - 3} more ${countries.length - 3 === 1 ? "country" : "countries"}` : "";
  return `Globe of active visitors by country: ${top.join(", ")}${more}.`;
}
