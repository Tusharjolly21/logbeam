/**
 * Soft limit (docs/spec/v1.md section 5): keep collecting up to 120% of the plan, warn at 80% and 100%, then stop.
 * - ok: below the warning threshold.
 * - warning: at or above 80%; show an upgrade hint.
 * - over: at or above 100%; still collecting, show an upgrade banner.
 * - blocked: at or above the hard cap (120%); the collector rejects events.
 */
export type UsageLevel = "ok" | "warning" | "over" | "blocked";

export interface LimitPolicy {
  warnAt: number;
  hardCapAt: number;
}

export const SOFT_LIMIT_POLICY: LimitPolicy = Object.freeze({ warnAt: 0.8, hardCapAt: 1.2 });

export interface UsageReport {
  used: number;
  limit: number;
  hardCap: number;
  level: UsageLevel;
}

export function evaluateUsage(used: number, limit: number, policy: LimitPolicy = SOFT_LIMIT_POLICY): UsageReport {
  const hardCap = Math.floor(limit * policy.hardCapAt);
  const level: UsageLevel =
    used >= hardCap ? "blocked" : used >= limit ? "over" : used >= limit * policy.warnAt ? "warning" : "ok";
  return { used, limit, hardCap, level };
}

/** Metering period: the current calendar month in UTC, [start, end). Independent of the billing anniversary so usage is easy to explain. */
export function usagePeriod(now: Date): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}
