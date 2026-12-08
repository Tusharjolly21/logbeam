import { countryName } from "../dashboard/labels";
import type { Driver, ExplainDimension, Explanation } from "./explain";

/**
 * The explanation in words, shared by the overview card, alert emails, Slack and webhooks, so every channel
 * says the same thing. No emoji or flags: plain text that reads in an email subject or a Slack line.
 */

const num = (n: number) => Math.round(Math.abs(n)).toLocaleString("en-US");
const signed = (n: number) => `${n < 0 ? "−" : "+"}${num(n)}`;
const pct = (r: number) => `${Math.round(Math.abs(r) * 100)}%`;

/** How a driver's value reads inside a sentence: "news.ycombinator.com", "direct visits", "/pricing", "India", "mobile". */
export function driverLabel(dimension: ExplainDimension, key: string): string {
  switch (dimension) {
    case "source":
      return key === "" ? "direct visits" : key;
    case "entry_page":
      return key === "" ? "an unknown page" : key;
    case "country":
      return key === "" ? "an unknown country" : countryName(key);
    case "device":
      return key === "" ? "unknown devices" : key.toLowerCase();
  }
}

/** "+1,204" or "−340": the driver's change in visitors. */
export const driverDelta = (d: Driver) => signed(d.delta);

export function headline(e: Explanation): string {
  if (e.current === 0 && e.previous === 0) return "No visitors in this period or the one before.";
  if (e.direction === "flat") return `Visitors are steady: ${num(e.current)} against ${num(e.previous)} in the previous period.`;
  if (e.change === null) return `Visitors went from none to ${num(e.current)}.`;
  return `Visitors are ${e.direction} ${pct(e.change)} (${signed(e.delta)}).`;
}

function lead(d: Driver, e: Explanation): string {
  const up = e.direction === "up";
  const most = d.share >= 0.5 ? "Most" : "Much";
  const label = driverLabel(d.dimension, d.key);
  const what = up ? "rise" : "drop";
  switch (d.dimension) {
    case "source": {
      const page = e.landing ? driverLabel("entry_page", e.landing.key) : null;
      if (up) {
        const landing = page ? `, landing on ${page}` : "";
        return d.isNew ? `${most} of the rise came from ${label}, a new source${landing}.` : `${most} of the rise came from ${label} (${driverDelta(d)})${landing}.`;
      }
      if (d.gone) return `${most} of the drop is ${label}, which sent no visitors this time.`;
      return `${most} of the drop is ${label}, with ${num(d.delta)} fewer visitors${page ? `, mostly to ${page}` : ""}.`;
    }
    case "entry_page":
      return up ? `${most} of the rise landed on ${label} (${driverDelta(d)}).` : `${most} of the drop is ${label}, with ${num(d.delta)} fewer visits starting there.`;
    case "country":
      return up ? `${most} of the rise came from visitors in ${label} (${driverDelta(d)}).` : `${most} of the drop is visitors in ${label} (${driverDelta(d)}).`;
    case "device":
      return `${most} of the ${what} is ${label} visitors (${driverDelta(d)}).`;
  }
}

/** The reason after the headline, or null when the numbers are steady. */
export function reason(e: Explanation): string | null {
  if (e.direction === "flat") return null;
  if (e.broad) return `The ${e.direction === "up" ? "rise" : "drop"} is spread across sources, pages and countries, with no single cause.`;
  const [first, ...rest] = e.drivers;
  let text = lead(first!, e);
  // The landing page already named in the lead is not repeated.
  const others = rest.filter((d) => !(e.landing && d.dimension === "entry_page" && d.key === e.landing.key));
  if (others.length > 0) text += ` Also ${others.map((d) => `${driverLabel(d.dimension, d.key)} ${driverDelta(d)}`).join(", ")}.`;
  return text;
}

/** Headline and reason as one line, for emails, Slack and webhooks. */
export function explanationText(e: Explanation): string {
  const r = reason(e);
  return r ? `${headline(e)} ${r}` : headline(e);
}
