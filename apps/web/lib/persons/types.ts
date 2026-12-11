import type { JourneyEvent } from "../journeys/types";

/**
 * People (Product mode). identify(userId) links a browser's anonymous id to the site's own user id; every
 * anonymous id ever linked to a user id is one of that person's devices, so their visits before sign-in and
 * on other devices read as one person. The first user id an anonymous id was linked to wins. Server events
 * sent with only a user_id are stored under the anonymous id "user:<id>", which links the same way.
 * Purchases and refunds never link: a payment provider's webhook stores its own customer id as user_id.
 * Stored in ClickHouse person_aliases and person_properties (db/clickhouse/005_persons.sql).
 */

/** One row of the people list. Times are ISO, UTC, and cover events sent while signed in. */
export interface PersonSummary {
  personId: string;
  firstSeen: string;
  lastSeen: string;
  /** Anonymous ids (browsers, devices, or "user:<id>" for server events) linked to this person. */
  deviceCount: number;
}

export interface PersonDevice {
  visitorId: string;
  /** First and last event this device sent while signed in, ISO, UTC. */
  firstSeen: string;
  lastSeen: string;
}

/** What a person did across all their devices, signed in or not, within the retention period. */
export interface PersonActivity {
  pageviews: number;
  events: number;
  /** Their first and last page view or custom event, ISO, UTC; null when none is stored. */
  firstEvent: string | null;
  lastEvent: string | null;
}

export interface Person extends PersonSummary {
  /** Traits sent with identify; a later identify overwrites the keys it sends. */
  properties: Record<string, unknown>;
  /** Most recently active first. */
  devices: PersonDevice[];
  activity: PersonActivity;
}

/** A page view or custom event of a person, with the device it came from. */
export interface PersonEvent extends JourneyEvent {
  visitorId: string;
}

export interface PersonListOptions {
  /** Case-insensitive text found in the user id or in the current value of any trait. */
  search?: string;
  limit: number;
  offset: number;
}

export interface PersonStore {
  /** People most recently active first (then by user id). */
  list(siteId: string, options: PersonListOptions): Promise<PersonSummary[]>;
  /** Null when the user id was never identified on the site. */
  get(siteId: string, personId: string): Promise<Person | null>;
  /** A person's page views and custom events from every device, newest first. Retried events count once. */
  events(siteId: string, personId: string, limit: number, offset: number): Promise<PersonEvent[]>;
  /** The person an anonymous id belongs to, or null when it was never identified. */
  personOf(siteId: string, visitorId: string): Promise<string | null>;
  /**
   * The current value of a few traits for several people at once (the people list shows names and emails).
   * People without any of the keys are left out.
   */
  traitsOf(siteId: string, personIds: readonly string[], keys: readonly string[]): Promise<Record<string, Record<string, unknown>>>;
}

/** Traits the people list reads to name each row. */
export const LABEL_TRAITS = ["name", "full_name", "first_name", "last_name", "email"] as const;

export const MAX_PERSON_LIST = 100;
export const MAX_PERSON_EVENTS = 500;
export const MAX_SEARCH_LENGTH = 200;
