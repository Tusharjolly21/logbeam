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
  /** True for the step that counts as the conversion. */
  conversion: boolean;
}

export interface JourneyVisit {
  start: string;
  /** Referrer host the visit came from; "" means direct. */
  referrer: string;
  /** Seconds from the visit's first to its last step. */
  durationSeconds: number;
  steps: JourneyStep[];
}

export interface Conversion {
  ts: string;
  path: string;
  /** The goal that matched, when the conversion is a goal. */
  goal: string | null;
  /** Seconds from the visitor's first event to the conversion. */
  afterFirstSeenSeconds: number;
}

export interface Journey {
  firstSeen: string;
  cameFrom: string;
  landedOn: string;
  country: string;
  device: string;
  browser: string;
  os: string;
  conversion: Conversion | null;
  /** Page views before the conversion, or all page views when there is none. */
  pagesBefore: number;
  visitCount: number;
  stepCount: number;
  /** Oldest first. */
  visits: JourneyVisit[];
}
