/** Where a launch happens. The room counts visitors from the platform's own hosts separately. */
export const PLATFORMS = ["producthunt", "hackernews", "x", "reddit", "linkedin", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];

export function isPlatform(v: unknown): v is Platform {
  return typeof v === "string" && (PLATFORMS as readonly string[]).includes(v);
}

/** A launch: a window of time on one site, watched live and summed up afterwards. */
export interface Launch {
  id: string;
  siteId: string;
  name: string;
  platform: Platform;
  /** The launch post; "" when not given. */
  postUrl: string;
  startsAt: Date;
  /** Exclusive. Ending a launch early moves it to the moment it was ended. */
  endsAt: Date;
  /** The goal counted as sign-ups; null when none was picked (or it was deleted). */
  goalId: string | null;
  /** Secret of the public recap link; null while the recap is private. */
  shareToken: string | null;
  createdAt: Date;
}

export interface NewLaunch {
  name: string;
  platform: Platform;
  postUrl: string;
  startsAt: Date;
  endsAt: Date;
  goalId: string | null;
}

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface LaunchStore {
  /** Newest start first. */
  list(siteId: string): Promise<Launch[]>;
  get(siteId: string, id: string): Promise<Launch | null>;
  /** The launch whose recap is shared under this token. */
  byToken(token: string): Promise<Launch | null>;
  /** Fails past MAX_LAUNCHES_PER_SITE. */
  add(siteId: string, input: NewLaunch): Promise<Launch | null>;
  /** Moves the end to `at` when that is earlier than the planned end and after the start. Returns the launch as stored. */
  end(siteId: string, id: string, at: Date): Promise<Launch | null>;
  /** Sets or clears the recap token. */
  setShareToken(siteId: string, id: string, token: string | null): Promise<Launch | null>;
  remove(siteId: string, id: string): Promise<boolean>;
}

export const MAX_LAUNCHES_PER_SITE = 100;
export const MAX_NAME = 80;
/** Launch windows people pick from, in hours. */
export const DURATIONS = [12, 24, 48, 72, 168] as const;
export const MAX_DURATION_MS = 14 * 86_400_000;
