import { createMemoryStores, type InviteEmail } from "@logbeam/auth";
import { createMemoryMailer } from "@logbeam/mailer";
import { describe, expect, it } from "vitest";
import { createInviteNotifier } from "./team-emails";
import { createTeams, safeNextPath, selfHostedSeatLimit, teamErrorMessage } from "./teams-core";

const invite = (over: Partial<InviteEmail> = {}): InviteEmail => ({
  to: "bob@example.com",
  workspaceName: "Acme",
  invitedBy: { id: "u1", email: "ada@example.com", emailVerifiedAt: null },
  role: "viewer",
  expiresAt: new Date(Date.now() + 7 * 86_400_000),
  ...over,
});

describe("invite email", () => {
  it("names the inviter, workspace and role, and links to /invite", async () => {
    const mailer = createMemoryMailer();
    await createInviteNotifier({ mailer, baseUrl: "https://app.logbeam.io", replyTo: "support@logbeam.io" }).invite(invite(), "tok+1");
    const [m] = mailer.outbox;
    expect(m).toMatchObject({ to: "bob@example.com", subject: "ada@example.com invited you to Acme on LogBeam", category: "team_invite", replyTo: "support@logbeam.io" });
    expect(m!.text).toContain("as a viewer");
    expect(m!.text).toContain("https://app.logbeam.io/invite?token=tok%2B1");
    expect(m!.text).toMatch(/expires in 7 days/);
  });

  it("escapes a workspace name in HTML", async () => {
    const mailer = createMemoryMailer();
    await createInviteNotifier({ mailer, baseUrl: "https://app.logbeam.io" }).invite(invite({ workspaceName: "<b>Acme</b>", role: "admin" }), "t");
    expect(mailer.outbox[0]!.html).not.toContain("<b>Acme</b>");
    expect(mailer.outbox[0]!.text).toContain("as an admin");
  });

  it("throws when the mailer could not send, so the invitation is not kept", async () => {
    const mailer = createMemoryMailer({ fail: "unavailable" });
    await expect(createInviteNotifier({ mailer, baseUrl: "https://app.logbeam.io" }).invite(invite(), "t")).rejects.toThrow(/unavailable/);
  });
});

describe("teams wiring", () => {
  it("sends invitations through the notifier and applies the seat policy", async () => {
    const { auth, team } = createMemoryStores();
    await auth.createUserWithWorkspace({ id: "u1", email: "ada@example.com", emailVerifiedAt: null, passwordHash: "x" }, { id: "w1", name: "Acme" });
    const mailer = createMemoryMailer();
    let limit: number | null = 2;
    const teams = createTeams({ store: team, accounts: auth, seats: { seatLimit: async () => limit }, notifier: createInviteNotifier({ mailer, baseUrl: "http://localhost:3000" }) });
    const actor = { userId: "u1", workspaceId: "w1" };
    expect((await teams.invite(actor, "bob@example.com", "viewer")).ok).toBe(true);
    expect(mailer.outbox).toHaveLength(1);
    expect(await teams.invite(actor, "cy@example.com", "viewer")).toEqual({ ok: false, error: "no_seats" });
    limit = null;
    expect((await teams.invite(actor, "cy@example.com", "viewer")).ok).toBe(true);
  });
});

describe("teams-core helpers", () => {
  it("reads LOGBEAM_MAX_SEATS, unlimited when unset or invalid", () => {
    expect(selfHostedSeatLimit({})).toBeNull();
    expect(selfHostedSeatLimit({ LOGBEAM_MAX_SEATS: "" })).toBeNull();
    expect(selfHostedSeatLimit({ LOGBEAM_MAX_SEATS: "3" })).toBe(3);
    expect(selfHostedSeatLimit({ LOGBEAM_MAX_SEATS: "0" })).toBeNull();
    expect(selfHostedSeatLimit({ LOGBEAM_MAX_SEATS: "lots" })).toBeNull();
  });

  it("only follows next paths on this site", () => {
    expect(safeNextPath("/invite?token=abc")).toBe("/invite?token=abc");
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath(undefined)).toBe("/dashboard");
  });

  it("refuses next paths a browser would read as another site", () => {
    // Browsers drop tabs and line breaks and read "\\" as "/": each of these opens evil.example.
    for (const trick of ["/\t/evil.example", "/\n/evil.example", "/\r\n/evil.example", "/\t\\evil.example", "/\\/evil.example", "/ /evil.example\u0000"]) {
      expect(safeNextPath(trick)).toBe("/dashboard");
    }
    expect(safeNextPath("/x", "/settings")).toBe("/x");
    expect(safeNextPath("/\t/evil.example", "/settings")).toBe("/settings");
  });

  it("keeps a next path on this site as it is", () => {
    const authorize = "/oauth/authorize?client_id=lbc_1&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&state=a%2Bb&scope=analytics%3Aread";
    expect(safeNextPath(authorize)).toBe(authorize);
    expect(safeNextPath("/dashboard/site-1/pages?path=%2Fpricing#top")).toBe("/dashboard/site-1/pages?path=%2Fpricing#top");
    expect(safeNextPath("/a/../settings")).toBe("/settings");
  });

  it("refuses paths whose dot segments fold into another site", () => {
    for (const trick of ["/.//evil.example", "/..//evil.example", "/%2e//evil.example", "/%2E%2E//evil.example", "/a/..//evil.example/x"]) {
      expect(safeNextPath(trick)).toBe("/dashboard");
    }
    expect(safeNextPath("/settings//x")).toBe("/settings//x");
  });

  it("has a message for every error", () => {
    expect(teamErrorMessage("no_seats")).toMatch(/seat/);
    expect(teamErrorMessage("wrong_account")).toMatch(/another email/);
  });
});
