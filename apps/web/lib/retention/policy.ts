import type { RetentionPolicy } from "./types";

type Env = Record<string, string | undefined>;

/**
 * Retention when billing is off (self-hosted): LOGBEAM_RETENTION_MONTHS for every workspace, or keep
 * everything when it is unset. A bad value throws at boot rather than deleting the wrong amount.
 */
export function selfHostedRetentionMonths(env: Env): number | null {
  const raw = env.LOGBEAM_RETENTION_MONTHS?.trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`LOGBEAM_RETENTION_MONTHS must be a whole number of months, at least 1 (got "${raw}")`);
  return n;
}

/** The plan decides on LogBeam Cloud; LOGBEAM_RETENTION_MONTHS (or nothing) when self-hosted. */
export function retentionPolicy(
  billing: { enabled: boolean; service: { getRetentionMonths(workspaceId: string): Promise<number | null> } },
  env: Env,
): RetentionPolicy {
  if (billing.enabled) return (workspaceId) => billing.service.getRetentionMonths(workspaceId);
  const months = selfHostedRetentionMonths(env);
  return async () => months;
}
