import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount } from "@/lib/format";
import { WORLD_SAMPLE } from "@/lib/marketing/content";
import { IconTile } from "../icon-tile";
import { GlobeIcon, MapIcon, PulseIcon } from "../icons";
import { WorldMap } from "../world-map";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";
import { WorldGlobe } from "./world-globe";

const POINTS = [
  { icon: <MapIcon />, title: "A map on every report", body: "Countries shaded by visitors. Click one to filter the whole dashboard." },
  { icon: <PulseIcon />, title: "A live globe", body: "Realtime pins each country with people on your site, and flashes as they arrive." },
] as const;

/** The world maps: a live globe beside the dotted country map, both on sample data. */
export function WorldSection() {
  const total = WORLD_SAMPLE.reduce((n, c) => n + c.visitors, 0);
  return (
    <section id="world" className="scroll-mt-20 overflow-hidden border-t border-line bg-surface-1 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading kicker="Worldwide" title="See where every visitor comes from.">
          Every visit is placed on the map by country. IP addresses are never stored.
        </SectionHeading>

        <Reveal className="mt-14">
          <div className="card grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[5fr_7fr] [&>*]:min-w-0">
            <div className="mx-auto w-full max-w-[22rem]">
              <WorldGlobe />
            </div>
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <IconTile tone="teal" size="sm">
                    <GlobeIcon />
                  </IconTile>
                  <span className="font-display text-base font-semibold tracking-tight">Countries</span>
                </div>
                <span className="chip">Sample data</span>
              </div>
              <WorldMap className="mt-4" values={WORLD_SAMPLE.map((c) => ({ country: c.country, value: c.visitors }))} label="Dotted world map of sample visitors by country." legend />
              <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {WORLD_SAMPLE.slice(0, 6).map((c) => (
                  <li key={c.country} className="flex items-center gap-2.5">
                    <span aria-hidden className="text-base leading-none">
                      {countryFlag(c.country)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{countryName(c.country)}</span>
                    <span className="tabular text-muted">{Math.round((c.visitors / total) * 100)}%</span>
                    <span className="tabular w-12 text-right font-medium">{formatCount(c.visitors)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {POINTS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.08}>
              <div className="flex items-start gap-3.5 rounded-[18px] border border-line bg-surface-0 p-4">
                <IconTile tone="teal">{p.icon}</IconTile>
                <div className="min-w-0">
                  <div className="font-medium">{p.title}</div>
                  <div className="mt-0.5 text-sm leading-snug text-muted">{p.body}</div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
