import type { Payer } from "../revenue/props";

/** One stored event of a visitor, as read for a journey. */
export interface JourneyEvent {
  /** Retried events share an id and count once. */
  id: string;
  /** ISO timestamp, UTC. */
  ts: string;
  type: "pageview" | "event";
  /** Custom event name; "page_view" for page views. */
  name: string;
  host: string;
  path: string;
  /** Referrer host as stored. Only meaningful on the first page view of a visit. */
  referrer: string;
  country: string;
  device: string;
  browser: string;
  os: string;
  /** Custom event properties; empty for page views. */
  props: Record<string, unknown>;
}

/** One row of the visitors list: a visitor id and what it did in the range. */
export interface VisitorRow {
  visitorId: string;
  firstSeen: string;
  lastSeen: string;
  pageviews: number;
  events: number;
  /** Path of the first page view in the range, "" if there was none. */
  entryPath: string;
  /** Referrer host of that first page view, blanked when it is the site itself. */
  entryReferrer: string;
  country: string;
  device: string;
  browser: string;
  os: string;
}

export interface JourneyStep {
  id: string;
  ts: string;
  kind: "pageview" | "event";
  /** Path the step happened on. */
  path: string;
  /** Custom event name, for kind "event". */
  name: string;
  props: Record<string, unknown>;
  /** Seconds until the visitor's next step in the same visit; null for the last step of a visit. */
  stayedSeconds: number | null;
  /** The goal this step completed, or null. A goal is a milestone, not a purchase. */
  goal: string | null;
  /** Set on the step where the visitor bought something; the journey ends there. */
  purchase: StepPurchase | null;
}

/** What a purchase step paid. */
export interface StepPurchase {
  /** Formatted with its currency, e.g. "$49.00". */
  amount: string;
}

export interface JourneyVisit {
  start: string;
  /** Referrer host the visit came from; "" means direct. */
  referrer: string;
  /** The visit began with the buyer coming back from a payment checkout (its referrer is "", not the checkout). */
  fromCheckout: boolean;
  /** Seconds from the visit's first to its last step. */
  durationSeconds: number;
  steps: JourneyStep[];
}

/** The visitor's purchase that a journey ends at. */
export interface Purchase {
  ts: string;
  /** The page the buyer was on when they paid. */
  path: string;
  /** Formatted with its currency, e.g. "$49.00". */
  amount: string;
  /** Seconds from the visitor's first event to the purchase. */
  afterFirstSeenSeconds: number;
  /** Who paid, as the payment provider knows them; null or missing when it did not say. */
  payer?: Payer | null;
}

/** The first time the visitor completed one goal. */
export interface GoalReached {
  goal: string;
  ts: string;
  path: string;
  /** Seconds from the visitor's first event to completing the goal. */
  afterFirstSeenSeconds: number;
}

export interface Journey {
  firstSeen: string;
  cameFrom: string;
  landedOn: string;
  /** Latest known country, device, browser and OS: the last event that has each (VPN or travel can change them). */
  country: string;
  /** Every country they came from, latest first; the first is `country`. More than one when they moved or used a VPN. */
  countries: string[];
  device: string;
  browser: string;
  os: string;
  /** The purchase the journey ends at, or null when they have not bought anything. */
  purchase: Purchase | null;
  /** Each goal they completed, once, in the order they first completed it. */
  goals: GoalReached[];
  /** Page views before the purchase, or all page views when there is none. */
  pagesBefore: number;
  visitCount: number;
  stepCount: number;
  /** Oldest first. */
  visits: JourneyVisit[];
}
