import type { AuthError, Workspace } from "@logbeam/auth";
import { stillBilling, type Subscription } from "@logbeam/billing";

export type DeletionBlocker = { workspace: Workspace; reason: "has_members" | "still_billing" };

export interface DeletionView {
  /** Workspaces deleted with the account, with their sites and data. */
  deletes: Workspace[];
  /** Shared workspaces the account just leaves. */
  leaves: Workspace[];
  /** What must be done first. Deleting is offered only when this is empty. */
  blockers: DeletionBlocker[];
}

/**
 * What the account page says about deleting the account. On top of the auth rule (no owned
 * workspace with other members), a workspace about to be deleted must not have a paid plan that
 * would keep charging. `subscriptionOf` is null when billing is off (self-hosted).
 */
export async function deletionView(
  plan: { deletes: Workspace[]; leaves: Workspace[]; blocking: Workspace[] },
  subscriptionOf: ((workspaceId: string) => Promise<Subscription | null>) | null,
): Promise<DeletionView> {
  const blockers: DeletionBlocker[] = plan.blocking.map((workspace) => ({ workspace, reason: "has_members" }));
  if (subscriptionOf) {
    for (const workspace of plan.deletes) {
      if (stillBilling(await subscriptionOf(workspace.id))) blockers.push({ workspace, reason: "still_billing" });
    }
  }
  return { deletes: plan.deletes, leaves: plan.leaves, blockers };
}

/** Messages for the account page, where they read differently from the login form's. */
export function accountErrorMessage(error: AuthError): string {
  switch (error) {
    case "invalid_credentials":
      return "That is not your current password.";
    case "weak_password":
      return "Use a new password of at least 10 characters.";
    case "invalid_name":
      return "Use a name of up to 80 characters, without < or >.";
    case "owns_shared_workspace":
      return "You own a workspace that has other members. Make someone else its owner first.";
    case "rate_limited":
      return "Too many attempts. Try again in 15 minutes.";
    default:
      return "Something went wrong. Try again.";
  }
}
