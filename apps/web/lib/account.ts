import "server-only";
import { auth } from "./auth";
import { billing } from "./billing";
import { deletionView, type DeletionView } from "./account-core";

/** What deleting this user's account would do, and what must happen first. */
export async function accountDeletion(userId: string): Promise<DeletionView> {
  const plan = await auth().service.deletionPlan(userId);
  const b = billing();
  return deletionView(plan, b.enabled ? (id) => b.service.getSubscription(id) : null);
}
