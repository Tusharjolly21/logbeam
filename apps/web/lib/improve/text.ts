import { spokenSourceName } from "../dashboard/source-name";
import { formatRate } from "../format";
import { pageLabel } from "../journeys/page-label";
import { formLabel, targetLabel } from "../problems/labels";
import { VITAL_THRESHOLDS } from "../stats/vitals";
import type { Check } from "./checks";
import { MIN_BUYERS } from "./buyers";
import { MIN_FUNNEL_REACHED } from "./funnels";
import { MIN_SPEED_SAMPLES } from "./speed";
import { rateOf, type ComparedDevice, type SpeedMetric, type Tip, type TipSection } from "./types";
import { MIN_DEVICE_SESSIONS, MIN_LANDING_SESSIONS } from "./visits";

/**
 * Tips in plain words. Every number in a sentence is one the rules used, and every comparison says what it is
 * compared with. Nothing here guesses a cause: a tip says what happened and what to look at. Only a purchase is a
 * "buyer"; funnel steps are "reached", never "converted".
 */

export interface TipWords {
  /** What to do: "Fix or redirect /old-pricing". */
  title: string;
  /** What happened, with its numbers. */
  sentence: string;
  /** What it is compared with, or where it came from. */
  detail: string;
  /** The short number at the end of the row: "34 visits", "72%". */
  figure: string;
  /** What the figure is: "bounce rate", "left". */
  figureLabel: string;
}

const full = new Intl.NumberFormat("en-US");
export const count = (n: number) => full.format(Math.round(n));
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "the home page" or the path, inside a sentence. */
export function pageInText(path: string): string {
  return path === "/" || path === "" ? "the home page" : pageLabel(path);
}

/** A source named in a sentence: "Google", "Hacker News", "indiehackers.com"; a page of the site as "a link on /blog". */
export function sourceInText(source: string): string {
  if (source.startsWith("/")) return `a link on ${pageInText(source)}`;
  return spokenSourceName(source);
}

const DEVICE_WORDS: Record<ComparedDevice, string> = { mobile: "phones", desktop: "computers" };

/** "4 s", "500 ms", "0.25": a vital's threshold as people read it. */
function threshold(metric: SpeedMetric, value: number): string {
  if (metric === "cls") return String(value);
  return value >= 1000 ? `${value / 1000} s` : `${value} ms`;
}

function slowWords(t: Extract<Tip, { kind: "slow_page" }>): TipWords {
  const [good, poor] = VITAL_THRESHOLDS[t.metric];
  const page = pageInText(t.path);
  const share = formatRate(t.poor / t.samples);
  const of = `${count(t.poor)} of ${plural(t.samples, "page load", "page loads")}`;
  const scale = `Google counts over ${threshold(t.metric, poor)} as poor and up to ${threshold(t.metric, good)} as good.`;
  const base = { detail: scale, figure: share, figureLabel: "poor" };
  switch (t.metric) {
    case "lcp":
      return { ...base, title: `Speed up ${page}`, sentence: `${capital(of)} (${share}) took longer than ${threshold(t.metric, poor)} to show the main content.` };
    case "inp":
      return { ...base, title: `Make ${page} respond faster`, sentence: `On ${of} (${share}), a click, tap or key press took longer than ${threshold(t.metric, poor)} to show a response.` };
    case "cls":
      return { ...base, title: `Stop ${page} from jumping while it loads`, sentence: `On ${of} (${share}), the layout shifted by more than ${threshold(t.metric, poor)}.` };
  }
}

export function tipWords(t: Tip): TipWords {
  switch (t.kind) {
    case "broken_page": {
      const page = pageInText(t.path);
      return {
        title: `Fix or redirect ${page}`,
        sentence: `${plural(t.hits, "visit", "visits")} landed on ${page}, a page that was not found.`,
        detail: t.from ? `${count(t.from.hits)} of them came from ${sourceInText(t.from.source)}.` : "Fix the link that leads there, or send the old address to the right page.",
        figure: count(t.hits),
        figureLabel: t.hits === 1 ? "visit" : "visits",
      };
    }
    case "rage_click": {
      const { name, kind } = targetLabel(t.target);
      const what = kind === "Area" ? `"${name}"` : `the "${name}" ${kind.toLowerCase()}`;
      return {
        title: `Check ${what} on ${pageInText(t.path)}`,
        sentence: `${plural(t.visitors, "visitor", "visitors")} clicked it over and over: ${plural(t.bursts, "burst", "bursts")} of 3 or more quick clicks.`,
        detail: "Often a slow button, or something that looks clickable but isn't.",
        figure: count(t.visitors),
        figureLabel: t.visitors === 1 ? "visitor" : "visitors",
      };
    }
    case "form_left": {
      const share = formatRate(t.left / t.started);
      const name = formLabel(t.form);
      return {
        title: `Make the ${/\bform$/i.test(name) ? name : `${name} form`} on ${pageInText(t.path)} easier to finish`,
        sentence: `People left it without sending ${count(t.left)} of the ${plural(t.started, "time", "times")} they started it (${share}).`,
        detail: t.stoppedAt
          ? `The field people stopped at most: "${t.stoppedAt.field}" (${count(t.stoppedAt.count)} of ${count(t.left)}). What they typed is never recorded.`
          : "What they typed is never recorded.",
        figure: share,
        figureLabel: "left",
      };
    }
    case "slow_page":
      return slowWords(t);
    case "landing_bounce": {
      const page = pageInText(t.path);
      const here = formatRate(rateOf(t.page));
      return {
        title: `Give visitors a next step on ${page}`,
        sentence: `Bounce rate is ${here} for visits that start on ${page}, against ${formatRate(rateOf(t.rest))} for visits that start anywhere else.`,
        detail: `${plural(t.page.sessions, "session", "sessions")} started there. A bounce is a session with one page view and nothing else.`,
        figure: here,
        figureLabel: "bounce rate",
      };
    }
    case "device_bounce": {
      const worse = DEVICE_WORDS[t.worse];
      const better = DEVICE_WORDS[t.better];
      const here = formatRate(rateOf(t.worseStats));
      return {
        title: t.worse === "mobile" ? "Check your site on a phone" : "Check your site on a computer",
        sentence: `Bounce rate is ${here} on ${worse}, against ${formatRate(rateOf(t.betterStats))} on ${better}.`,
        detail: `${plural(t.worseStats.sessions, "session", "sessions")} on ${worse}, ${count(t.betterStats.sessions)} on ${better}. A bounce is a session with one page view and nothing else.`,
        figure: here,
        figureLabel: `bounce on ${worse}`,
      };
    }
    case "funnel_leak": {
      const dropped = t.reached - t.went;
      const share = formatRate(dropped / t.reached);
      return {
        title: `Help people get from "${t.from}" to "${t.to}"`,
        sentence: `Of ${plural(t.reached, "visitor", "visitors")} who reached "${t.from}", ${count(dropped)} (${share}) did not go on to "${t.to}".`,
        detail: `In your funnel "${t.funnel}", this step loses the biggest share of people.`,
        figure: share,
        figureLabel: "stop here",
      };
    }
    case "buyer_source": {
      const name = t.source === "" ? "Direct visits" : spokenSourceName(t.source);
      const buyerShare = formatRate(t.buyers / t.allBuyers);
      const visitShare = formatRate(t.visits / t.allVisits);
      const whose = t.buyers === 0 ? `For none of the ${plural(t.allBuyers, "buyer", "buyers")}` : `For ${count(t.buyers)} of ${plural(t.allBuyers, "buyer", "buyers")}`;
      const detail = `${whose}, the first visit in the 30 days before paying came from ${name}. ${count(t.visits)} of ${plural(t.allVisits, "visitor", "visitors")} came from it.`;
      return t.direction === "more"
        ? { title: `Get more visitors from ${name}`, sentence: `${name} brought ${buyerShare} of your buyers but ${visitShare} of your visitors.`, detail, figure: buyerShare, figureLabel: "of buyers" }
        : {
            title: `Find out why visitors from ${name} rarely buy`,
            sentence: `${name} brought ${visitShare} of your visitors but ${t.buyers === 0 ? "none" : buyerShare} of your buyers.`,
            detail,
            figure: buyerShare,
            figureLabel: "of buyers",
          };
    }
  }
}

export const SECTION_WORDS: Record<TipSection, { title: string; about: string }> = {
  fix: { title: "Fix what's broken", about: "Broken pages, buttons people fight with, forms they give up on and slow pages." },
  keep: { title: "Keep more visitors", about: "Where visits end sooner than on the rest of your site." },
  grow: { title: "Grow what works", about: "Where your buyers come from, against where your visitors come from." },
};

export const CHECK_NAMES: Record<Check["area"], string> = {
  problems: "Broken pages, rage clicks and forms",
  speed: "Page speed",
  landing: "Landing pages",
  devices: "Phones and computers",
  funnels: "Funnels",
  buyers: "Where buyers come from",
};

/** The one line under a check's name. */
export function checkLine(c: Check): string {
  const things = (n: number) => plural(n, "thing", "things");
  switch (c.why) {
    case "tips":
      return `${things(c.tips)} to improve, listed above.`;
    case "error":
      return "Couldn't check this right now. Try again in a minute.";
    case "never_sent":
      return c.area === "problems"
        ? "Not watched yet. The site problems add-on finds broken pages, rage clicks and forms people leave."
        : "Not measured yet. The web vitals add-on measures how fast each page loads and responds.";
    case "none_in_period":
      return c.area === "problems" ? "None came in during this period." : "No page speed data came in during this period.";
    case "few_samples":
      return `No page had ${MIN_SPEED_SAMPLES} measured page loads yet, too few to judge.`;
    case "few_sessions":
      return c.area === "landing"
        ? `No landing page had ${MIN_LANDING_SESSIONS} sessions yet, too few to compare.`
        : `Needs ${MIN_DEVICE_SESSIONS} sessions on phones and on computers to compare.`;
    case "no_funnels":
      return "No funnels saved yet. Save one to see the step where people stop.";
    case "few_reached":
      return `No funnel step had ${MIN_FUNNEL_REACHED} visitors yet, too few to judge.`;
    case "no_sales":
      return "No sales recorded in this period.";
    case "few_buyers":
      return `${plural(c.buyers, "buyer", "buyers")} so far. Needs ${MIN_BUYERS} to compare sources.`;
    case "checked":
      switch (c.area) {
        case "problems":
          return "A few came in, none often enough to need a fix first.";
        case "speed":
          return `${plural(c.looked, "page", "pages")} had enough page loads, and none had a quarter or more of them rated poor.`;
        case "landing":
          return c.looked === 1 ? "Your busiest landing page doesn't bounce far more than the rest of the site." : `None of your ${count(c.looked)} busiest landing pages bounces far more than the rest of the site.`;
        case "devices":
          return "No big bounce rate gap between phones and computers.";
        case "funnels":
          return `${plural(c.looked, "funnel", "funnels")} checked, and no step loses half or more of the people who reach it.`;
        case "buyers":
          return `${plural(c.looked, "buyer", "buyers")}, and no source brings far more or far fewer of them than its share of visitors.`;
      }
  }
}

/** The period inside a sentence: "in the last 30 days", "today", "in Dec 1 – Dec 5". `label` is rangeLabel's. */
export function periodPhrase(label: string): string {
  if (/^last /i.test(label)) return `in the ${label.toLowerCase()}`;
  if (label === "Today" || label === "Yesterday") return label.toLowerCase();
  return `in ${label}`;
}
