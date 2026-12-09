import { findPlan, type PlanCatalog } from "./plans";
import { createPostgresBillingStore, type Queryable } from "./postgres-store";
import { complimentarySubscription, isComplimentary, stillBilling } from "./subscription";

/**
 * What happened to one workspace:
 * - granted: it now has the complimentary plan.
 * - unchanged: it already had that complimentary plan.
 * - kept_paid: it pays through a provider (or is in a card trial) that renews, which is left alone. A plan already
 *   set to cancel is replaced: it would end on its own and leave the workspace without a plan.
 */
export type GrantOutcome = "granted" | "unchanged" | "kept_paid";

export interface GrantResult {
  workspaceId: string;
  workspaceName: string;
  outcome: GrantOutcome;
}

export class GrantError extends Error {}

/**
 * Gives every workspace the person owns a complimentary plan, so its sites keep counting whatever the plan limits
 * say (the founder's own workspace when limits are switched on). Safe to run again. A workspace that pays is left
 * alone; to replace a paid plan, cancel it first (a cancelled trial or plan is replaced at once). Throws GrantError for an unknown plan or address.
 */
export async function grantComplimentaryPlan(
  db: Queryable,
  input: { email: string; planId: string; catalog: PlanCatalog; now?: Date },
): Promise<GrantResult[]> {
  if (!findPlan(input.catalog, input.planId)) throw new GrantError(`There is no plan "${input.planId}". Plans: ${input.catalog.plans.map((p) => p.id).join(", ")}.`);
  const { rows } = await db.query(
    `SELECT w.id, w.name FROM users u
       JOIN memberships m ON m.user_id = u.id AND m.role = 'owner'
       JOIN workspaces w ON w.id = m.workspace_id
      WHERE lower(u.email) = lower($1)
      ORDER BY w.created_at`,
    [input.email.trim()],
  );
  if (rows.length === 0) throw new GrantError(`No workspace is owned by ${input.email.trim()}. Use the address you sign in to LogBeam with.`);
  const store = createPostgresBillingStore(db);
  const now = input.now ?? new Date();
  const results: GrantResult[] = [];
  for (const r of rows) {
    const workspaceId = String(r.id);
    const current = await store.getSubscription(workspaceId);
    let outcome: GrantOutcome;
    if (stillBilling(current) && !current!.cancelAtPeriodEnd) outcome = "kept_paid";
    else if (isComplimentary(current) && current!.planId === input.planId && current!.status === "active") outcome = "unchanged";
    else {
      // A time just after the stored one, so the write always wins over an older trial or lapsed plan.
      const at = current && current.lastEventAt >= now ? new Date(current.lastEventAt.getTime() + 1) : now;
      await store.saveIfNewer(complimentarySubscription(workspaceId, input.planId, at));
      outcome = "granted";
    }
    results.push({ workspaceId, workspaceName: String(r.name), outcome });
  }
  return results;
}
