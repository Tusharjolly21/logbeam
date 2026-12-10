import type { ReactNode } from "react";
import { platformName, windowLabel } from "@/lib/launches/format";
import { PLATFORM_INFO } from "@/lib/launches/platforms";
import type { Launch } from "@/lib/launches/types";
import { brandIcon } from "@/lib/icons/brands";
import { CalendarIcon, ExternalIcon } from "../icons";
import { LaunchClock } from "./launch-clock";
import { PlatformMark } from "./platform-mark";
import { ZoneTag } from "../viewer-clock";

/**
 * The top of a launch room or recap: the platform's logo on a glow in its brand colour, the launch's name and
 * window, the live clock, and the recap sentence. A beam sweeps across once when it appears. `switchable`: the
 * window's zone is the viewer's clock and can be changed from it (in the dashboard; a public recap names its zone).
 */
export function LaunchHero({
  launch,
  timeZone,
  sentence,
  now,
  eyebrow,
  actions,
  switchable = false,
}: {
  launch: Launch;
  timeZone: string;
  sentence: string;
  now: Date;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  switchable?: boolean;
}) {
  const brand = PLATFORM_INFO[launch.platform].brand;
  const glow = (brand && brandIcon(brand).color) || "var(--accent)";
  return (
    <section className="card relative overflow-hidden p-5 sm:p-6">
      <span aria-hidden className="pointer-events-none absolute -right-24 -top-28 size-72 rounded-full opacity-[0.16] blur-3xl" style={{ background: glow }} />
      <span aria-hidden className="anim-beam pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent)_8%,transparent),transparent)]" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <PlatformMark platform={launch.platform} size={52} className="anim-rise" />
          <div className="min-w-0">
            {eyebrow}
            <h1 className="font-display text-[1.6rem] font-semibold leading-tight tracking-tight">{launch.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span>{launch.platform === "other" ? "Launch" : `On ${platformName(launch)}`}</span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon width={13} height={13} />
                {windowLabel(launch, timeZone, !switchable)}
                {switchable && <ZoneTag at={launch.endsAt} dot={false} className="ml-0.5" />}
              </span>
              {launch.postUrl && (
                <a href={launch.postUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                  View post
                  <ExternalIcon width={12} height={12} />
                </a>
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
          <LaunchClock startsAt={launch.startsAt.toISOString()} endsAt={launch.endsAt.toISOString()} now={now.toISOString()} />
          {actions}
        </div>
      </div>
      <p className="relative mt-5 max-w-3xl text-[15px] leading-relaxed text-ink/85 anim-rise" style={{ ["--delay" as string]: "120ms" }}>
        {sentence}
      </p>
    </section>
  );
}
