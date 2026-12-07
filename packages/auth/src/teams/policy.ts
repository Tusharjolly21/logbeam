import type { Role } from "../types";

/**
 * Who may do what to whom in a workspace. Pure functions, so the pages (which buttons to show)
 * and the service (what to allow) cannot drift apart.
 *
 * - Owners and admins manage members; viewers only read.
 * - You can give a role up to your own: admins can invite admins and viewers. Only an owner makes owners, by transfer.
 * - You can change or remove someone only if their role is below yours. The owner is never removed.
 * - Anyone but the owner can leave. The owner transfers ownership first.
 */
const RANK: Record<Role, number> = { viewer: 0, admin: 1, owner: 2 };

export function canManageMembers(actor: Role): boolean {
  return RANK[actor] >= RANK.admin;
}

export function canGrant(actor: Role, role: Role): boolean {
  return canManageMembers(actor) && role !== "owner" && RANK[role] <= RANK[actor];
}

/** Whether `actor` may change the role of, or remove, a member whose role is `target`. */
export function canManage(actor: Role, target: Role): boolean {
  return canManageMembers(actor) && RANK[target] < RANK[actor];
}

export function canLeave(role: Role): boolean {
  return role !== "owner";
}
