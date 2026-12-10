"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { zoneSummary } from "@/lib/timezone-names";
import {
  BROWSER_ZONE_COOKIE,
  CLOCK_COOKIE,
  clockCookie,
  clockLabel,
  clockOptions,
  clockTitle,
  needsRefresh,
  type ViewerClock,
} from "@/lib/viewer-clock";
import { Select, type SelectOption } from "./select";

const ClockContext = createContext<ViewerClock | null>(null);

/** Zone ids this runtime knows. Falls back to UTC alone on older runtimes. */
function knownZones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
}

function writeCookie(name: typeof CLOCK_COOKIE | typeof BROWSER_ZONE_COOKIE, value: string) {
  document.cookie = clockCookie(name, value, location.protocol === "https:");
}

/**
 * Hands the viewer's clock (worked out on the server from their cookies) to every ZoneTag on a site's pages. On
 * the first page someone opens, the server cannot know their zone yet: the browser reports it here, in a cookie,
 * and the page is drawn again in it.
 */
export function ClockProvider({ clock, children }: { clock: ViewerClock; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const mine = browserTimeZone();
    if (!mine) return;
    if (mine !== clock.mineZone) writeCookie(BROWSER_ZONE_COOKIE, mine);
    if (needsRefresh(clock, mine)) router.refresh();
  }, [clock, router]);
  return <ClockContext.Provider value={clock}>{children}</ClockContext.Provider>;
}

/** The viewer's clock, or null outside a site's pages. */
export function useViewerClock(): ViewerClock | null {
  return useContext(ClockContext);
}

/**
 * The small "UTC+5:30" beside a time, saying which clock it is on. Clicking it opens the clock menu: your own time,
 * the site's time, or any zone (searchable). The pick is remembered in this browser and the page redraws in it.
 * `at` is the instant shown beside it, so the offset is the one in force then (daylight saving). `dot` puts a
 * middle dot before it, for "1:06 PM · UTC+5:30".
 */
export function ZoneTag({ at, dot = true, className = "" }: { at?: string | Date; dot?: boolean; className?: string }) {
  const clock = useViewerClock();
  const router = useRouter();
  const [, start] = useTransition();
  // The full zone list is built in the browser only, once, the first time it can be needed.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const instant = at ? new Date(at) : undefined;
  const options = useMemo<SelectOption[]>(() => {
    if (!clock) return [];
    const now = new Date();
    if (!ready) return [{ value: clock.choice, label: clockLabel(clock, now) }];
    return clockOptions(clock, knownZones(), now).map((o, i, all) => ({
      value: o.value,
      label: o.label,
      hint: o.hint,
      dividerBefore: i > 0 && all[i - 1]!.pinned && !o.pinned,
    }));
  }, [clock, ready]);

  if (!clock) return null;
  const label = clockLabel(clock, instant);
  const choose = (value: string) => {
    writeCookie(CLOCK_COOKIE, value);
    start(() => router.refresh());
  };
  return (
    <span className={`inline-flex items-baseline whitespace-nowrap ${className}`}>
      {dot && (
        <span aria-hidden className="px-1 text-muted">
          ·
        </span>
      )}
      <Select
        value={clock.choice}
        onChange={choose}
        options={options}
        aria-label={`Time zone of these times: ${label}`}
        title={clockTitle(clock)}
        trigger={label}
        listMinWidth={300}
        searchPlaceholder="Search a city or time zone"
        footer={`Charts and daily totals keep counting days in the site's time zone, ${zoneSummary(clock.siteZone)}.`}
        className="zone-tag tabular rounded-md px-1 -mx-1 text-muted transition-colors hover:bg-[var(--nav-hover)] hover:text-ink data-[open]:bg-[var(--nav-hover)] data-[open]:text-ink"
      />
    </span>
  );
}
