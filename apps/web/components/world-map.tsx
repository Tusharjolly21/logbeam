import type { Tone } from "@/lib/dashboard/marks";
import { countryName } from "@/lib/dashboard/labels";
import { dotMapLayers, MAP_WIDTH, pinPoint } from "@/lib/geo/dot-map";
import { flatHeight } from "@/lib/geo/world";
import { formatCount } from "@/lib/format";

/** Opacity of each shade level, 1 (fewest) to 4 (most). */
const LEVEL_OPACITY = [0, 0.32, 0.55, 0.78, 1] as const;

const HEIGHT = flatHeight(MAP_WIDTH);

/**
 * Dotted world map, drawn on the server as plain SVG. Countries with a value are tinted in the accent,
 * darker for more; every other country is a quiet grey dot. With `href`, a country is a link (the
 * Countries panel uses it to filter the report). With `pin`, one country gets a pulsing pin.
 */
export function WorldMap({
  values = [],
  label,
  unit = "visitors",
  href,
  pin,
  legend = false,
  className = "",
}: {
  values?: ReadonlyArray<{ country: string; value: number }>;
  /** Ignored: maps use the accent. */
  tone?: Tone;
  /** What the map shows, for screen readers. */
  label: string;
  /** Word after a country's number in its tooltip. */
  unit?: string;
  href?: (country: string) => string;
  /** Alpha-2 code of a country to mark with a pin. */
  pin?: string;
  /** A "Fewer / More" key below the map. */
  legend?: boolean;
  className?: string;
}) {
  const { base, countries } = dotMapLayers(values);
  // One colour for every map: the accent, so maps match the chart line instead of a panel tint.
  const color = "var(--accent)";
  const pinAt = pin ? pinPoint(pin) : null;
  return (
    <figure className={className}>
      <svg
        viewBox={`0 -1.5 ${MAP_WIDTH} ${HEIGHT + 1}`}
        role="img"
        aria-label={label}
        className="block h-auto w-full overflow-visible"
        fill="none"
        strokeLinecap="round"
      >
        <path d={base} stroke="currentColor" strokeWidth={1.3} className="text-[var(--text-primary)] opacity-[0.13]" />
        {countries.map((c) => {
          const title = `${countryName(c.country)}: ${formatCount(c.value)} ${unit}`;
          const shape = (
            <path
              d={c.d}
              stroke={color}
              strokeWidth={c.small ? 2.6 : 1.45}
              strokeOpacity={LEVEL_OPACITY[c.level as 1 | 2 | 3 | 4]}
              className="transition-[stroke-width] duration-150 group-hover/country:[stroke-width:2] group-focus-visible/country:[stroke-width:2]"
            />
          );
          return href ? (
            <a key={c.country} href={href(c.country)} aria-label={title} className="group/country outline-none">
              <title>{title}</title>
              {shape}
            </a>
          ) : (
            <g key={c.country} className="group/country">
              <title>{title}</title>
              {shape}
            </g>
          );
        })}
        {pinAt && (
          <g transform={`translate(${pinAt.x} ${pinAt.y})`} aria-hidden>
            <circle r={8} fill={color} opacity={0.3} className="origin-center animate-ping [transform-box:fill-box] motion-reduce:hidden" />
            <circle r={8} fill={color} opacity={0.18} />
            <circle r={4} fill={color} stroke="var(--surface-1)" strokeWidth={1.5} />
          </g>
        )}
      </svg>
      {legend && countries.length > 0 && (
        <figcaption className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-muted" aria-hidden>
          Fewer
          {LEVEL_OPACITY.slice(1).map((o) => (
            <span key={o} className="size-2 rounded-full" style={{ background: color, opacity: o }} />
          ))}
          More
        </figcaption>
      )}
    </figure>
  );
}
