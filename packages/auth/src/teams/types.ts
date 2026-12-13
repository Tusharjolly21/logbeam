import type { Role, User } from "../types";

/** Roles an invitation can grant. A workspace gets a new owner only by transfer. */
export type InviteRole = Exclude<Role, "owner">;
export const INVITE_ROLES: readonly InviteRole[] = ["admin", "viewer"];

export interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: Role;
  joinedAt: Date;
}

/** A pending invitation as shown on the members page. The token itself is never stored. */
export interface Invite {
  id: string;
  workspaceId: string;
  email: string;
  role: InviteRole;
  invitedBy: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export interface StoredInvite extends Invite {
  /** SHA-256 of the emailed token, hex. */
  tokenHash: string;
}

/** Room a workspace has for invitations, checked by {@link TeamStore.saveInvite}. */
export interface InviteLimits {
  /** Members plus live invitations allowed. Null means no limit. */
  seatLimit: number | null;
  /** Open invitations allowed, expired ones included. */
  maxOpen: number;
}

export type SaveInviteResult = "saved" | "no_seats" | "too_many_invites";

/** Persistence port for the teams module. Postgres in production, memory in tests and demo mode. */
export interface TeamStore {
  /** Members of a workspace: the owner first, then by join time. */
  listMembers(workspaceId: string): Promise<Member[]>;
  /** Open invitations of a workspace, newest first, expired ones included. */
  listInvites(workspaceId: string): Promise<Invite[]>;
  /**
   * Saves an invitation if the workspace has room for it. An open one for the same address in the
   * same workspace is replaced entirely (id, token, role, expiry), so sending again acts as
   * "resend" and the old link stops working; it never counts against itself.
   *
   * The check and the save are one step: two invitations saved at the same moment cannot both
   * take the last seat. Members plus live invitations (other addresses, not expired at the
   * invitation's createdAt) plus this one must fit `seatLimit`, and open invitations to other
   * addresses, expired ones included, must stay under `maxOpen`. Nothing is saved otherwise.
   */
  saveInvite(invite: StoredInvite, limits: InviteLimits): Promise<SaveInviteResult>;
  /** Deletes an invitation of this workspace. Returns whether one was deleted. */
  deleteInvite(workspaceId: string, inviteId: string): Promise<boolean>;
  /** The invitation behind a link, with the name of its workspace (the invitee is not a member yet). */
  findInviteByTokenHash(tokenHash: string): Promise<(StoredInvite & { workspaceName: string; invitedByEmail: string | null; invitedByName: string | null }) | null>;
  /**
   * Deletes the invitation and adds the user to its workspace with its role, together. Null when
   * the token is unknown or expired at `now`. A user who is already a member keeps their role.
   * Atomic, so two requests racing with one link cannot both use it.
   */
  acceptInvite(tokenHash: string, userId: string, now: Date): Promise<{ workspaceId: string; role: InviteRole } | null>;
  /** Changes the role of a member who is not the owner. Returns whether a row changed. */
  setRole(workspaceId: string, userId: string, role: InviteRole): Promise<boolean>;
  /**
   * Removes a member who is not the owner. Access stops on their next request: sessions are
   * checked against memberships every time. Returns whether they were removed.
   */
  removeMember(workspaceId: string, userId: string): Promise<boolean>;
  /** Makes `toUserId` (a member) the owner and the current owner `fromUserId` an admin, in one step. */
  transferOwnership(workspaceId: string, fromUserId: string, toUserId: string): Promise<boolean>;
}

/** How many people a workspace may have, members plus open invitations. Null means no limit. */
export interface SeatPolicy {
  seatLimit(workspaceId: string): Promise<number | null>;
}

export interface InviteEmail {
  /** Address the invitation is for. */
  to: string;
  workspaceName: string;
  /** Who sent it, as shown in the email. */
  invitedBy: User;
  role: InviteRole;
  expiresAt: Date;
}

/**
 * Delivers invitation emails. The app implements it with @logbeam/mailer. Throw when the email
 * could not be handed to the provider.
 */
export interface InviteNotifier {
  invite(email: InviteEmail, token: string): Promise<void>;
}
