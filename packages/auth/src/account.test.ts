import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createMemoryStores } from "./memory-store";
import { createPostgresStore } from "./postgres-store";
import { createAuthService } from "./service";
import { createPostgresTeamStore } from "./teams/postgres-store";
import { createTeamService } from "./teams/service";
import type { TeamStore } from "./teams/types";
import type { AuthStore } from "./types";

const PW = "correct horse battery";

/** Account page flows, against memory and (with TEST_DATABASE_URL) Postgres. */
function accountScenarios(label: string, stores: () => { auth: AuthStore; team: TeamStore }, opts: { skip?: boolean; before?: () => Promise<void> } = {}) {
  describe.skipIf(!!opts.skip)(`account (${label})`, () => {
    let s: { auth: AuthStore; team: TeamStore };
    let tokens: string[] = [];
    const services = () => {
      const auth = createAuthService({ store: s.auth });
      const team = createTeamService({ store: s.team, accounts: s.auth, notifier: { invite: async (_e, t) => void tokens.push(t) } });
      return { auth, team };
    };
    async function signUp(email: string) {
      const r = await services().auth.signUp(email, PW);
      if (!r.ok) throw new Error(r.error);
      const ws = (await services().auth.resolveSession(r.value.token))!.workspace;
      return { user: r.value.user, token: r.value.token, workspaceId: ws.id };
    }

    beforeEach(async () => {
      await opts.before?.();
      s = stores();
      tokens = [];
    });

    it("sets and clears a display name, which teammates see", async () => {
      const ada = await signUp("ada@example.com");
      const { auth, team } = services();
      expect(await auth.updateProfile(ada.user.id, "  Ada   Lovelace ")).toMatchObject({ ok: true, value: { name: "Ada Lovelace" } });
      const roster = await team.roster({ userId: ada.user.id, workspaceId: ada.workspaceId });
      expect(roster.ok && roster.value.members[0]?.name).toBe("Ada Lovelace");
      expect(await auth.updateProfile(ada.user.id, "x".repeat(81))).toEqual({ ok: false, error: "invalid_name" });
      expect(await auth.updateProfile(ada.user.id, "<script>")).toEqual({ ok: false, error: "invalid_name" });
      expect(await auth.updateProfile(ada.user.id, "   ")).toMatchObject({ ok: true, value: { name: null } });
    });

    it("changes the password only with the current one, ending every other session", async () => {
      const ada = await signUp("ada@example.com");
      const other = await services().auth.signIn("ada@example.com", PW, "ip");
      if (!other.ok) throw new Error(other.error);
      const { auth } = services();
      expect(await auth.changePassword(ada.user.id, ada.workspaceId, "wrong one", "a brand new password")).toEqual({ ok: false, error: "invalid_credentials" });
      expect(await auth.changePassword(ada.user.id, ada.workspaceId, PW, "short")).toEqual({ ok: false, error: "weak_password" });
      const changed = await auth.changePassword(ada.user.id, ada.workspaceId, PW, "a brand new password");
      if (!changed.ok) throw new Error(changed.error);
      expect(await auth.resolveSession(ada.token)).toBeNull();
      expect(await auth.resolveSession(other.value.token)).toBeNull();
      expect((await auth.resolveSession(changed.value.token))?.workspace.id).toBe(ada.workspaceId);
      expect((await auth.signIn("ada@example.com", PW, "ip")).ok).toBe(false);
      expect((await auth.signIn("ada@example.com", "a brand new password", "ip")).ok).toBe(true);
    });

    it("deletes the account with the workspaces nobody else is in", async () => {
      const ada = await signUp("ada@example.com");
      const { auth } = services();
      expect(await auth.deletionPlan(ada.user.id)).toMatchObject({ deletes: [{ id: ada.workspaceId }], leaves: [], blocking: [] });
      expect(await auth.deleteAccount(ada.user.id, "wrong")).toEqual({ ok: false, error: "invalid_credentials" });
      expect(await auth.deleteAccount(ada.user.id, PW)).toEqual({ ok: true, value: { deletedWorkspaceIds: [ada.workspaceId] } });
      expect(await auth.resolveSession(ada.token)).toBeNull();
      expect((await auth.signIn("ada@example.com", PW, "ip")).ok).toBe(false);
      expect(await s.auth.findWorkspace(ada.workspaceId, ada.user.id)).toBeNull();
      // The address can sign up again, fresh.
      expect((await auth.signUp("ada@example.com", PW)).ok).toBe(true);
    });

    it("refuses while the account owns a workspace with other members, and leaves shared ones", async () => {
      const ada = await signUp("ada@example.com");
      const bob = await signUp("bob@example.com");
      const { auth, team } = services();
      await team.invite({ userId: ada.user.id, workspaceId: ada.workspaceId }, "bob@example.com", "viewer");
      await team.acceptInvite(tokens[0]!, bob.user);

      expect(await auth.deletionPlan(ada.user.id)).toMatchObject({ deletes: [], blocking: [{ id: ada.workspaceId }] });
      expect(await auth.deleteAccount(ada.user.id, PW)).toEqual({ ok: false, error: "owns_shared_workspace" });
      expect((await auth.signIn("ada@example.com", PW, "ip")).ok).toBe(true);

      // Bob owns only his own workspace and is a viewer in Ada's: his own goes, Ada's stays without him.
      expect(await auth.deletionPlan(bob.user.id)).toMatchObject({ deletes: [{ id: bob.workspaceId }], leaves: [{ id: ada.workspaceId }], blocking: [] });
      expect(await auth.deleteAccount(bob.user.id, PW)).toEqual({ ok: true, value: { deletedWorkspaceIds: [bob.workspaceId] } });
      const roster = await team.roster({ userId: ada.user.id, workspaceId: ada.workspaceId });
      expect(roster.ok && roster.value.members.map((m) => m.email)).toEqual(["ada@example.com"]);
      // Now Ada's workspace is hers alone, so her account can go.
      expect((await auth.deleteAccount(ada.user.id, PW)).ok).toBe(true);
    });
  });
}

accountScenarios("memory", () => createMemoryStores());

const url = process.env.TEST_DATABASE_URL;
const SCHEMA = "auth_account_test";
let pool: Pool | undefined;
beforeAll(async () => {
  if (!url) return;
  const setup = new Pool({ connectionString: url });
  await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);
  await setup.end();
  pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
  for (const f of ["001_auth.sql", "011_email_auth.sql", "017_auth_rate_limits.sql", "038_auth_rate_limit_take.sql", "019_teams.sql", "020_account.sql", "039_invite_save.sql"]) {
    await pool.query(readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8"));
  }
});
afterAll(async () => { await pool?.end(); });

accountScenarios("postgres", () => ({ auth: createPostgresStore(pool!), team: createPostgresTeamStore(pool!) }), {
  skip: !url,
  before: async () => { await pool!.query("TRUNCATE workspace_invites, auth_tokens, sessions, memberships, workspaces, users CASCADE"); },
});
