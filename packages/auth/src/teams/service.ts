import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createLimiter, type Limiter } from "../service";
import type { AuthStore, Role, User } from "../types";
import { canGrant, canLeave, canManage, canManageMembers } from "./policy";
import { INVITE_ROLES, type Invite, type InviteNotifier, type InviteRole, type Member, type SeatPolicy, type TeamStore } from "./types";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Open invitations per workspace, a guard against using invites to send mail where seats are unlimited. */
export const MAX_OPEN_INVITES = 50;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type TeamError =
  /** The acting user's role does not allow this, or they are not a member. */
  | "forbidden"
  | "invalid_email"
  | "invalid_role"
  | "already_member"
  /** Members plus open invitations would go over the plan's seats. */
  | "no_seats"
  | "too_many_invites"
  | "rate_limited"
  /** No notifier, or it could not hand the email over. The invitation is not kept. */
  | "email_unavailable"
  /** The link is unknown, used, revoked or expired. */
  | "invalid_invite"
  /** Signed in as someone other than the invited address. */
  | "wrong_account"
  | "not_found"
  /** The owner cannot leave or be removed; they transfer ownership first. */
  | "owner_must_transfer";

export type TeamResult<T> = { ok: true; value: T } | { ok: false; error: TeamError };

/** The member acting, as found in the session. Their role is read again from the store on every call. */
export interface Actor {
  userId: string;
  workspaceId: string;
}

export interface TeamServiceOptions {
  store: TeamStore;
  /** Users and memberships, from the auth store. */
  accounts: Pick<AuthStore, "findUserById" | "findWorkspace">;
  /** Plan seats. Without it there is no seat limit (self-hosted). */
  seats?: SeatPolicy;
  /** Sends invitation emails. Without it inviting answers email_unavailable. */
  notifier?: InviteNotifier;
  /** Invitations sent per workspace: every one counts. Default 20 an hour. */
  limiter?: Limiter;
  /**
   * Invitations sent to one address, from any workspace: every one counts. Default 5 a day. Stops
   * many workspaces (or resends) being used to flood one inbox.
   */
  recipientLimiter?: Limiter;
  now?: () => Date;
}

export type TeamService = ReturnType<typeof createTeamService>;

/** What an invitation link offers, shown before it is accepted. */
export interface InvitePreview {
  email: string;
  role: InviteRole;
  workspaceId: string;
  workspaceName: string;
  /** Who sent it, when that account still exists. */
  invitedById: string | null;
  invitedByEmail: string | null;
  /** Their display name, when they set one. */
  invitedByName: string | null;
  expiresAt: Date;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const fail = <T>(error: TeamError): TeamResult<T> => ({ ok: false, error });
const done = <T>(value: T): TeamResult<T> => ({ ok: true, value });

export function createTeamService(opts: TeamServiceOptions) {
  const { store, accounts, seats, notifier } = opts;
  const now = opts.now ?? (() => new Date());
  const limiter = opts.limiter ?? createLimiter(() => now().getTime(), 20, 60 * 60 * 1000);
  const recipientLimiter = opts.recipientLimiter ?? createLimiter(() => now().getTime(), 5, 24 * 60 * 60 * 1000);

  const roleOf = async (a: Actor): Promise<Role | null> => (await accounts.findWorkspace(a.workspaceId, a.userId))?.role ?? null;
  const live = (i: Invite) => i.expiresAt.getTime() > now().getTime();

  async function memberRole(workspaceId: string, userId: string): Promise<Role | null> {
    return (await store.listMembers(workspaceId)).find((m) => m.userId === userId)?.role ?? null;
  }

  return {
    /** Members and open invitations. Any member may see them. */
    async roster(actor: Actor): Promise<TeamResult<{ members: Member[]; invites: Invite[] }>> {
      if (!(await roleOf(actor))) return fail("forbidden");
      const [members, invites] = await Promise.all([store.listMembers(actor.workspaceId), store.listInvites(actor.workspaceId)]);
      return done({ members, invites });
    },

    /** Seats in use (members plus live invitations) and the plan's limit, null when unlimited. */
    async seatUsage(workspaceId: string): Promise<{ used: number; limit: number | null }> {
      const [members, invites, limit] = await Promise.all([
        store.listMembers(workspaceId),
        store.listInvites(workspaceId),
        seats ? seats.seatLimit(workspaceId) : Promise.resolve(null),
      ]);
      return { used: members.length + invites.filter(live).length, limit };
    },

    /**
     * Emails an invitation link. Inviting an address that already has an open invitation replaces
     * it (new link, role and expiry). Each person, invited or joined, takes a seat.
     */
    async invite(actor: Actor, email: string, role: string): Promise<TeamResult<Invite>> {
      const actorRole = await roleOf(actor);
      if (!actorRole || !canManageMembers(actorRole)) return fail("forbidden");
      const address = email.trim();
      if (!EMAIL_RE.test(address) || address.length > 254) return fail("invalid_email");
      if (!INVITE_ROLES.includes(role as InviteRole)) return fail("invalid_role");
      if (!canGrant(actorRole, role as InviteRole)) return fail("forbidden");

      const lower = address.toLowerCase();
      const [members, invites, limit] = await Promise.all([
        store.listMembers(actor.workspaceId),
        store.listInvites(actor.workspaceId),
        seats ? seats.seatLimit(actor.workspaceId) : Promise.resolve(null),
      ]);
      if (members.some((m) => m.email.toLowerCase() === lower)) return fail("already_member");
      // An open invitation for this address is replaced, so it does not count twice.
      const others = invites.filter((i) => i.email.toLowerCase() !== lower);
      if (others.length >= MAX_OPEN_INVITES) return fail("too_many_invites");
      if (limit !== null && members.length + others.filter(live).length + 1 > limit) return fail("no_seats");
      if (!notifier) return fail("email_unavailable");
      const inviter = await accounts.findUserById(actor.userId);
      if (!inviter) return fail("forbidden");
      const key = `invite|${actor.workspaceId}`;
      const recipientKey = `invite-to|${lower}`;
      // take() checks and counts in one step, so a burst of requests cannot all pass the check.
      if (!(await limiter.take(key)) || !(await recipientLimiter.take(recipientKey))) return fail("rate_limited");

      const token = randomBytes(32).toString("base64url");
      const created = now();
      const invite: Invite = {
        id: randomUUID(),
        workspaceId: actor.workspaceId,
        email: address,
        role: role as InviteRole,
        invitedBy: actor.userId,
        createdAt: created,
        expiresAt: new Date(created.getTime() + INVITE_TTL_MS),
      };
      // The counts above give a clear answer in the usual case; the store checks again as it saves,
      // so two invitations sent at the same moment cannot both take the last seat.
      const saved = await store.saveInvite({ ...invite, tokenHash: sha256(token) }, { seatLimit: limit, maxOpen: MAX_OPEN_INVITES });
      if (saved !== "saved") return fail(saved);
      const ws = await accounts.findWorkspace(actor.workspaceId, actor.userId);
      try {
        await notifier.invite({ to: address, workspaceName: ws?.name ?? "a workspace", invitedBy: inviter, role: invite.role, expiresAt: invite.expiresAt }, token);
      } catch {
        // Do not keep a seat for an invitation nobody received.
        await store.deleteInvite(actor.workspaceId, invite.id);
        return fail("email_unavailable");
      }
      return done(invite);
    },

    /** Withdraws an invitation: its link stops working and its seat is freed. */
    async revokeInvite(actor: Actor, inviteId: string): Promise<TeamResult<void>> {
      const actorRole = await roleOf(actor);
      if (!actorRole || !canManageMembers(actorRole)) return fail("forbidden");
      const invite = (await store.listInvites(actor.workspaceId)).find((i) => i.id === inviteId);
      if (!invite) return fail("not_found");
      if (!canGrant(actorRole, invite.role)) return fail("forbidden");
      await store.deleteInvite(actor.workspaceId, inviteId);
      return done(undefined);
    },

    /** What an invitation link is for, to show before it is accepted. Null when it cannot be used. */
    async previewInvite(token: string): Promise<InvitePreview | null> {
      if (!token) return null;
      const inv = await store.findInviteByTokenHash(sha256(token));
      if (!inv || !live(inv)) return null;
      return { email: inv.email, role: inv.role, workspaceId: inv.workspaceId, workspaceName: inv.workspaceName, invitedById: inv.invitedByEmail ? inv.invitedBy : null, invitedByEmail: inv.invitedByEmail, invitedByName: inv.invitedByName, expiresAt: inv.expiresAt };
    },

    /**
     * Adds the signed-in user to the invitation's workspace. The link only works for the address it
     * was sent to, so a forwarded link cannot be used by someone else.
     */
    async acceptInvite(token: string, user: User): Promise<TeamResult<{ workspaceId: string; role: InviteRole }>> {
      if (!token) return fail("invalid_invite");
      const hash = sha256(token);
      const inv = await store.findInviteByTokenHash(hash);
      if (!inv || !live(inv)) return fail("invalid_invite");
      if (inv.email.toLowerCase() !== user.email.toLowerCase()) return fail("wrong_account");
      const joined = await store.acceptInvite(hash, user.id, now());
      return joined ? done(joined) : fail("invalid_invite");
    },

    async changeRole(actor: Actor, userId: string, role: string): Promise<TeamResult<void>> {
      const actorRole = await roleOf(actor);
      if (!actorRole || !canManageMembers(actorRole)) return fail("forbidden");
      if (!INVITE_ROLES.includes(role as InviteRole)) return fail("invalid_role");
      const target = await memberRole(actor.workspaceId, userId);
      if (!target) return fail("not_found");
      if (userId === actor.userId || !canManage(actorRole, target) || !canGrant(actorRole, role as InviteRole)) return fail("forbidden");
      await store.setRole(actor.workspaceId, userId, role as InviteRole);
      return done(undefined);
    },

    /** Removes a member below the actor's role, or lets a member who is not the owner leave. */
    async removeMember(actor: Actor, userId: string): Promise<TeamResult<void>> {
      const actorRole = await roleOf(actor);
      if (!actorRole) return fail("forbidden");
      const target = await memberRole(actor.workspaceId, userId);
      if (!target) return fail("not_found");
      if (userId === actor.userId) {
        if (!canLeave(actorRole)) return fail("owner_must_transfer");
      } else if (target === "owner") {
        return fail("owner_must_transfer");
      } else if (!canManage(actorRole, target)) {
        return fail("forbidden");
      }
      return (await store.removeMember(actor.workspaceId, userId)) ? done(undefined) : fail("not_found");
    },

    /** The owner hands the workspace to another member and becomes an admin. */
    async transferOwnership(actor: Actor, toUserId: string): Promise<TeamResult<void>> {
      if ((await roleOf(actor)) !== "owner") return fail("forbidden");
      if (toUserId === actor.userId) return fail("forbidden");
      if (!(await memberRole(actor.workspaceId, toUserId))) return fail("not_found");
      return (await store.transferOwnership(actor.workspaceId, actor.userId, toUserId)) ? done(undefined) : fail("not_found");
    },
  };
}
