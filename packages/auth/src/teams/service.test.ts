import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAuthService } from "../service";
import { createMemoryStores } from "../memory-store";
import { createPostgresStore } from "../postgres-store";
import type { AuthStore } from "../types";
import { createPostgresTeamStore } from "./postgres-store";
import { createTeamService, INVITE_TTL_MS, type Actor } from "./service";
import type { InviteEmail, TeamStore } from "./types";

const PW = "correct horse battery";

interface Stores { auth: AuthStore; team: TeamStore }

/**
 * The same scenarios against the in-memory stores and, when TEST_DATABASE_URL is set (CI does),
 * against Postgres, so both adapters keep the same behavior.
 */
function teamScenarios(label: string, stores: () => Stores, opts: { skip?: boolean; before?: () => Promise<void> } = {}) {
  describe.skipIf(!!opts.skip)(`teams (${label})`, () => {
    let t = 0;
    let sent: { email: InviteEmail; token: string }[] = [];
    let seatLimit: number | null = null;
    let notifierFails = false;
    let s: Stores;

    const setup = () => {
      const auth = createAuthService({ store: s.auth, now: () => new Date(t) });
      const team = createTeamService({
        store: s.team,
        accounts: s.auth,
        seats: { seatLimit: async () => seatLimit },
        notifier: {
          async invite(email, token) {
            if (notifierFails) throw new Error("provider down");
            sent.push({ email, token });
          },
        },
        now: () => new Date(t),
      });
      return { auth, team };
    };

    async function signUp(email: string) {
      const { auth } = setup();
      const r = await auth.signUp(email, PW);
      if (!r.ok) throw new Error(r.error);
      const session = await auth.resolveSession(r.value.token);
      return { user: r.value.user, token: r.value.token, actor: { userId: r.value.user.id, workspaceId: session!.workspace.id } satisfies Actor };
    }

    /** Owner Ada invites someone, who signs up and accepts. */
    async function join(owner: Actor, email: string, role: "admin" | "viewer") {
      const { team } = setup();
      const inv = await team.invite(owner, email, role);
      if (!inv.ok) throw new Error(inv.error);
      const who = await signUp(email);
      const acc = await team.acceptInvite(sent.at(-1)!.token, who.user);
      if (!acc.ok) throw new Error(acc.error);
      return { ...who, actor: { userId: who.user.id, workspaceId: owner.workspaceId } };
    }

    beforeEach(async () => {
      await opts.before?.();
      s = stores();
      t = new Date("2026-12-07T10:00:00Z").getTime();
      sent = [];
      seatLimit = null;
      notifierFails = false;
    });

    it("shows the inviter's display name on the invitation once they set one", async () => {
      const ada = await signUp("ada@example.com");
      await s.auth.setName(ada.user.id, "Ada Lovelace");
      const { team } = setup();
      expect((await team.invite(ada.actor, "bob@example.com", "viewer")).ok).toBe(true);
      expect(await team.previewInvite(sent[0]!.token)).toMatchObject({ invitedById: ada.user.id, invitedByEmail: "ada@example.com", invitedByName: "Ada Lovelace" });
    });

    it("invites by email, then the invitee accepts and gets the role", async () => {
      const ada = await signUp("ada@example.com");
      const { team } = setup();
      const inv = await team.invite(ada.actor, " Bob@Example.com ", "viewer");
      expect(inv.ok).toBe(true);
      expect(sent).toHaveLength(1);
      expect(sent[0]!.email).toMatchObject({ to: "Bob@Example.com", role: "viewer", invitedBy: { email: "ada@example.com" } });
      expect(sent[0]!.email.workspaceName).toBe("ada's workspace");
      expect(await team.previewInvite(sent[0]!.token)).toMatchObject({ email: "Bob@Example.com", role: "viewer", workspaceId: ada.actor.workspaceId, workspaceName: "ada's workspace", invitedByEmail: "ada@example.com", invitedByName: null });

      const bob = await signUp("bob@example.com");
      const acc = await team.acceptInvite(sent[0]!.token, bob.user);
      expect(acc).toEqual({ ok: true, value: { workspaceId: ada.actor.workspaceId, role: "viewer" } });

      const roster = await team.roster(ada.actor);
      if (!roster.ok) throw new Error(roster.error);
      expect(roster.value.members.map((m) => [m.email, m.role])).toEqual([["ada@example.com", "owner"], ["bob@example.com", "viewer"]]);
      expect(roster.value.invites).toEqual([]);
      // The link works once.
      expect(await team.acceptInvite(sent[0]!.token, bob.user)).toEqual({ ok: false, error: "invalid_invite" });
      expect(await team.previewInvite(sent[0]!.token)).toBeNull();
    });

    it("only accepts the link for the address it was sent to", async () => {
      const ada = await signUp("ada@example.com");
      const { team } = setup();
      await team.invite(ada.actor, "bob@example.com", "viewer");
      const eve = await signUp("eve@example.com");
      expect(await team.acceptInvite(sent[0]!.token, eve.user)).toEqual({ ok: false, error: "wrong_account" });
      // The invitation is still there for Bob.
      expect(await team.previewInvite(sent[0]!.token)).not.toBeNull();
    });

    it("expires invitations after 7 days, and they stop holding a seat", async () => {
      const ada = await signUp("ada@example.com");
      seatLimit = 2;
      const { team } = setup();
      await team.invite(ada.actor, "bob@example.com", "viewer");
      expect(await team.seatUsage(ada.actor.workspaceId)).toEqual({ used: 2, limit: 2 });
      expect((await team.invite(ada.actor, "cy@example.com", "viewer")).ok).toBe(false);
      t += INVITE_TTL_MS;
      expect(await team.previewInvite(sent[0]!.token)).toBeNull();
      const bob = await signUp("bob@example.com");
      expect(await team.acceptInvite(sent[0]!.token, bob.user)).toEqual({ ok: false, error: "invalid_invite" });
      expect(await team.seatUsage(ada.actor.workspaceId)).toEqual({ used: 1, limit: 2 });
    });

    it("counts members and open invitations against the plan's seats", async () => {
      const ada = await signUp("ada@example.com");
      seatLimit = 1;
      const { team } = setup();
      expect(await team.invite(ada.actor, "bob@example.com", "viewer")).toEqual({ ok: false, error: "no_seats" });
      seatLimit = 3;
      expect((await team.invite(ada.actor, "bob@example.com", "viewer")).ok).toBe(true);
      expect((await team.invite(ada.actor, "cy@example.com", "admin")).ok).toBe(true);
      expect(await team.invite(ada.actor, "dee@example.com", "viewer")).toEqual({ ok: false, error: "no_seats" });
      // Sending again to an invited address replaces that invitation, so it needs no new seat.
      t += 60_000;
      expect((await team.invite(ada.actor, "BOB@example.com", "admin")).ok).toBe(true);
      const roster = await team.roster(ada.actor);
      if (!roster.ok) throw new Error(roster.error);
      expect(roster.value.invites.map((i) => [i.email, i.role])).toEqual([["BOB@example.com", "admin"], ["cy@example.com", "admin"]]);
      // The first link to Bob stopped working; the new one works.
      expect(await team.previewInvite(sent[0]!.token)).toBeNull();
      expect(await team.previewInvite(sent[2]!.token)).toMatchObject({ role: "admin" });
    });

    it("never lets two invitations sent at the same moment take the last seat", async () => {
      const ada = await signUp("ada@example.com");
      seatLimit = 2;
      const { team } = setup();
      const results = await Promise.all([
        team.invite(ada.actor, "bob@example.com", "viewer"),
        team.invite(ada.actor, "cy@example.com", "viewer"),
        team.invite(ada.actor, "dee@example.com", "viewer"),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok).map((r) => !r.ok && r.error)).toEqual(["no_seats", "no_seats"]);
      // Only the saved invitation was emailed.
      expect(sent).toHaveLength(1);
      expect(await team.seatUsage(ada.actor.workspaceId)).toEqual({ used: 2, limit: 2 });
    });

    it("checks seats and open invitations as the store saves", async () => {
      const ada = await signUp("ada@example.com");
      const base = { workspaceId: ada.actor.workspaceId, role: "viewer" as const, invitedBy: ada.user.id, createdAt: new Date(t), expiresAt: new Date(t + INVITE_TTL_MS) };
      const save = (id: string, email: string, limits: { seatLimit: number | null; maxOpen: number }) =>
        s.team.saveInvite({ ...base, id, email, tokenHash: `hash-${id}` }, limits);
      expect(await save("i1", "bob@example.com", { seatLimit: 2, maxOpen: 50 })).toBe("saved");
      expect(await save("i2", "cy@example.com", { seatLimit: 2, maxOpen: 50 })).toBe("no_seats");
      // Replacing Bob's invitation needs no new seat.
      expect(await save("i3", "BOB@example.com", { seatLimit: 2, maxOpen: 50 })).toBe("saved");
      expect(await save("i4", "cy@example.com", { seatLimit: null, maxOpen: 1 })).toBe("too_many_invites");
      expect(await save("i5", "cy@example.com", { seatLimit: null, maxOpen: 2 })).toBe("saved");
      expect((await s.team.listInvites(ada.actor.workspaceId)).map((i) => i.id).sort()).toEqual(["i3", "i5"]);
    });

    it("limits how many invitations one address gets in a day", async () => {
      const ada = await signUp("ada@example.com");
      const { team } = setup();
      for (let i = 0; i < 5; i++) {
        expect((await team.invite(ada.actor, i % 2 ? "BOB@example.com" : "bob@example.com", "viewer")).ok).toBe(true);
        t += 60_000;
      }
      expect(await team.invite(ada.actor, "bob@example.com", "viewer")).toEqual({ ok: false, error: "rate_limited" });
      // Other addresses are not affected.
      expect((await team.invite(ada.actor, "cy@example.com", "viewer")).ok).toBe(true);
      t += 24 * 60 * 60 * 1000;
      expect((await team.invite(ada.actor, "bob@example.com", "viewer")).ok).toBe(true);
    });

    it("refuses to invite existing members and bad input", async () => {
      const ada = await signUp("ada@example.com");
      const { team } = setup();
      expect(await team.invite(ada.actor, "ADA@example.com", "viewer")).toEqual({ ok: false, error: "already_member" });
      expect(await team.invite(ada.actor, "not-an-email", "viewer")).toEqual({ ok: false, error: "invalid_email" });
      expect(await team.invite(ada.actor, "bob@example.com", "owner")).toEqual({ ok: false, error: "invalid_role" });
      expect(await team.invite(ada.actor, "bob@example.com", "superuser")).toEqual({ ok: false, error: "invalid_role" });
      expect(sent).toEqual([]);
    });

    it("does not keep an invitation whose email could not be sent", async () => {
      const ada = await signUp("ada@example.com");
      notifierFails = true;
      const { team } = setup();
      expect(await team.invite(ada.actor, "bob@example.com", "viewer")).toEqual({ ok: false, error: "email_unavailable" });
      expect(await team.seatUsage(ada.actor.workspaceId)).toEqual({ used: 1, limit: null });
    });

    it("lets viewers see the team but not change it", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await join(ada.actor, "bob@example.com", "viewer");
      const { team } = setup();
      expect((await team.roster(bob.actor)).ok).toBe(true);
      expect(await team.invite(bob.actor, "cy@example.com", "viewer")).toEqual({ ok: false, error: "forbidden" });
      expect(await team.changeRole(bob.actor, ada.user.id, "viewer")).toEqual({ ok: false, error: "forbidden" });
      expect(await team.removeMember(bob.actor, ada.user.id)).toEqual({ ok: false, error: "owner_must_transfer" });
    });

    it("lets admins manage viewers but not other admins or the owner", async () => {
      const ada = await signUp("ada@example.com");
      const amy = await join(ada.actor, "amy@example.com", "admin");
      const al = await join(ada.actor, "al@example.com", "admin");
      const vic = await join(ada.actor, "vic@example.com", "viewer");
      const { team } = setup();
      expect((await team.invite(amy.actor, "new@example.com", "admin")).ok).toBe(true);
      expect(await team.changeRole(amy.actor, al.user.id, "viewer")).toEqual({ ok: false, error: "forbidden" });
      expect(await team.removeMember(amy.actor, al.user.id)).toEqual({ ok: false, error: "forbidden" });
      expect(await team.changeRole(amy.actor, ada.user.id, "admin")).toEqual({ ok: false, error: "forbidden" });
      expect(await team.transferOwnership(amy.actor, amy.user.id)).toEqual({ ok: false, error: "forbidden" });
      // An admin can promote a viewer to admin (a role up to their own), and remove a viewer.
      expect(await team.changeRole(amy.actor, vic.user.id, "admin")).toEqual({ ok: true, value: undefined });
      expect(await team.changeRole(ada.actor, vic.user.id, "viewer")).toEqual({ ok: true, value: undefined });
      expect(await team.removeMember(amy.actor, vic.user.id)).toEqual({ ok: true, value: undefined });
      // Nobody changes their own role.
      expect(await team.changeRole(ada.actor, ada.user.id, "viewer")).toEqual({ ok: false, error: "forbidden" });
    });

    it("ends access as soon as a member is removed, and moves their session to their own workspace", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await join(ada.actor, "bob@example.com", "viewer");
      const { auth, team } = setup();
      // Bob signed up first, so his own workspace is his first; switch into Ada's.
      expect(await auth.switchWorkspace(bob.token, ada.actor.workspaceId)).toBe(true);
      expect((await auth.resolveSession(bob.token))?.workspace).toMatchObject({ id: ada.actor.workspaceId, role: "viewer" });
      expect(await team.removeMember(ada.actor, bob.user.id)).toEqual({ ok: true, value: undefined });
      const after = await auth.resolveSession(bob.token);
      expect(after?.workspace.id).not.toBe(ada.actor.workspaceId);
      expect(after?.workspace.role).toBe("owner");
      expect(await auth.switchWorkspace(bob.token, ada.actor.workspaceId)).toBe(false);
    });

    it("lets members leave, but the owner must transfer first", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await join(ada.actor, "bob@example.com", "admin");
      const { team } = setup();
      expect(await team.removeMember(ada.actor, ada.user.id)).toEqual({ ok: false, error: "owner_must_transfer" });
      expect(await team.removeMember(bob.actor, bob.user.id)).toEqual({ ok: true, value: undefined });
      expect(await team.roster(bob.actor)).toEqual({ ok: false, error: "forbidden" });
    });

    it("transfers ownership in one step", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await join(ada.actor, "bob@example.com", "viewer");
      const { team } = setup();
      expect(await team.transferOwnership(ada.actor, "nobody")).toEqual({ ok: false, error: "not_found" });
      expect(await team.transferOwnership(ada.actor, bob.user.id)).toEqual({ ok: true, value: undefined });
      const roster = await team.roster(ada.actor);
      if (!roster.ok) throw new Error(roster.error);
      expect(roster.value.members.map((m) => [m.email, m.role])).toEqual([["bob@example.com", "owner"], ["ada@example.com", "admin"]]);
      expect(await team.transferOwnership(ada.actor, bob.user.id)).toEqual({ ok: false, error: "forbidden" });
      // Ada, now an admin, can leave.
      expect(await team.removeMember(ada.actor, ada.user.id)).toEqual({ ok: true, value: undefined });
    });

    it("revokes an invitation so its link stops working", async () => {
      const ada = await signUp("ada@example.com");
      const { team } = setup();
      const inv = await team.invite(ada.actor, "bob@example.com", "viewer");
      if (!inv.ok) throw new Error(inv.error);
      const other = await signUp("zed@example.com");
      expect(await team.revokeInvite(other.actor, inv.value.id)).toEqual({ ok: false, error: "not_found" });
      expect(await team.revokeInvite(ada.actor, inv.value.id)).toEqual({ ok: true, value: undefined });
      expect(await team.previewInvite(sent[0]!.token)).toBeNull();
    });

    it("lets someone new create an account from an invitation and land in the team's workspace", async () => {
      const ada = await signUp("ada@example.com");
      const { auth, team } = setup();
      await team.invite(ada.actor, "new@example.com", "viewer");
      const token = sent[0]!.token;
      const preview = await team.previewInvite(token);
      const created = await auth.createAccount(preview!.email, PW, { verified: true });
      if (!created.ok) throw new Error(created.error);
      expect(created.value.emailVerifiedAt).not.toBeNull();
      // No workspace yet, so no session can start before the invitation is accepted.
      expect((await auth.startSession(created.value.id, ada.actor.workspaceId)).ok).toBe(false);
      expect((await team.acceptInvite(token, created.value)).ok).toBe(true);
      const session = await auth.startSession(created.value.id, ada.actor.workspaceId);
      if (!session.ok) throw new Error(session.error);
      expect((await auth.resolveSession(session.value.token))?.workspace).toMatchObject({ id: ada.actor.workspaceId, role: "viewer" });
      expect(await auth.workspacesFor(created.value.id)).toHaveLength(1);
      expect(await auth.createAccount("NEW@example.com", PW, { verified: false })).toEqual({ ok: false, error: "email_taken" });
    });

    it("gives someone with no workspace left a new one when they sign in", async () => {
      const ada = await signUp("ada@example.com");
      const { auth, team } = setup();
      await team.invite(ada.actor, "new@example.com", "viewer");
      const created = await auth.createAccount("new@example.com", PW, { verified: true });
      if (!created.ok) throw new Error(created.error);
      await team.acceptInvite(sent[0]!.token, created.value);
      await team.removeMember(ada.actor, created.value.id);
      const signedIn = await auth.signIn("new@example.com", PW, "ip");
      if (!signedIn.ok) throw new Error(signedIn.error);
      const session = await auth.resolveSession(signedIn.value.token);
      expect(session?.workspace).toMatchObject({ name: "new's workspace", role: "owner" });
    });

    it("lists a user's workspaces oldest first", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await join(ada.actor, "bob@example.com", "viewer");
      const { auth } = setup();
      expect((await auth.workspacesFor(bob.user.id)).map((w) => [w.name, w.role])).toEqual([
        ["ada's workspace", "viewer"],
        ["bob's workspace", "owner"],
      ]);
    });
  });
}

teamScenarios("memory", () => createMemoryStores());

const url = process.env.TEST_DATABASE_URL;
let pool: Pool | undefined;
const SCHEMA = "auth_teams_test";
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");

beforeAll(async () => {
  if (!url) return;
  const setup = new Pool({ connectionString: url });
  await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);
  await setup.end();
  pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
  for (const f of ["001_auth.sql", "011_email_auth.sql", "017_auth_rate_limits.sql", "038_auth_rate_limit_take.sql", "019_teams.sql", "020_account.sql", "039_invite_save.sql"]) await pool.query(sql(f));
});
afterAll(async () => { await pool?.end(); });

teamScenarios("postgres", () => ({ auth: createPostgresStore(pool!), team: createPostgresTeamStore(pool!) }), {
  skip: !url,
  before: async () => { await pool!.query("TRUNCATE workspace_invites, auth_tokens, sessions, memberships, workspaces, users CASCADE"); },
});
