import { localDate, startOfLocalDay } from "./timezone";
import { clockGap, sameZone, zoneLongName, zoneSummary } from "./timezone-names";

export interface TimeZonePromptText {
  viewerZone: string;
  /** For people who can change it: "Show this site in India Standard Time?" */
  title: string;
  /** For viewers, who cannot. */
  viewerTitle: string;
  body: string;
  switchLabel: string;
  keepLabel: string;
}

const clock = (tz: string, at: Date) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(at).replace(/ /g, " ");

/**
 * The words of the "use my time zone" prompt, or null when the site already follows the viewer's zone (or shows
 * the same clock, like London and UTC in winter). The body spells out what the gap means in their own hours:
 * where "Today" begins for them, and what a visit at this very moment reads as.
 */
export function timeZonePrompt(siteTz: string, viewerTz: string, now: Date): TimeZonePromptText | null {
  if (sameZone(siteTz, viewerTz)) return null;
  const gap = clockGap(siteTz, viewerTz, now);
  if (!gap) return null;
  const site = zoneSummary(siteTz, now);
  const mine = zoneLongName(viewerTz, now);
  const siteMidnight = startOfLocalDay(localDate(now, siteTz), siteTz);
  return {
    viewerZone: viewerTz,
    title: `Show this site in ${mine}?`,
    viewerTitle: `This site's times are in ${site}`,
    body:
      `Days and times here follow ${site}, ${gap} your clock. So "Today" starts at ${clock(viewerTz, siteMidnight)} your time, ` +
      `and a visit right now shows as ${clock(siteTz, now)} instead of ${clock(viewerTz, now)}.`,
    switchLabel: `Use ${mine}`,
    keepLabel: `Keep ${siteTz === "UTC" ? "UTC" : zoneLongName(siteTz, now)}`,
  };
}
