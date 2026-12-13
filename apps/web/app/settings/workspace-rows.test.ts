import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./members/actions", () => ({
  inviteMember: vi.fn(),
  resendInvite: vi.fn(),
  revokeInvite: vi.fn(),
  changeRole: vi.fn(),
  removeMember: vi.fn(),
  transferOwnership: vi.fn(),
  leaveWorkspace: vi.fn(),
}));
vi.mock("./ai-access/actions", () => ({ createToken: vi.fn(), revokeToken: vi.fn(), disconnectApp: vi.fn() }));

const { TeamView } = await import("./members/team-view");
const { ConnectedApps } = await import("./ai-access/connected-apps");
const { RevokeMenu } = await import("./ai-access/token-forms");

const render = <P extends object>(c: (p: P) => React.ReactNode, p: P) => renderToStaticMarkup(createElement(c as never, p as never));

const owner = {
  userId: "u1",
  name: "Tushar",
  email: "owner@example.com",
  role: "owner" as const,
  roleLabel: "Owner",
  joined: "Dec 1",
  self: true,
  roleOptions: [],
  canRemove: false,
  canMakeOwner: false,
  canLeave: false,
};
const viewerRole = { value: "viewer", label: "Viewer", help: "Sees reports" };
const team = (over: Partial<Parameters<typeof TeamView>[0]> = {}) => ({
  workspaceName: "Nexus",
  members: [owner],
  invites: [],
  inviteRoles: [viewerRole],
  seats: { limit: null },
  roles: null,
  ...over,
});

describe("Members rows", () => {
  it("shows an invite row and the people tray, with no tabs", () => {
    const html = render(TeamView, team());
    expect(html).toContain("Invite someone");
    expect(html).toContain("Send invite");
    expect(html).toContain("People · 1");
    expect(html).toContain(">You<");
    expect(html).not.toContain('role="tab"');
  });

  it("says every seat is taken instead of the invite form when the plan is full", () => {
    const html = render(TeamView, team({ seats: { limit: 1 } }));
    expect(html).toContain("Every seat is taken");
    expect(html).not.toContain("Send invite");
  });

  it("hides the invite tray from people who cannot invite, and lists pending invitations", () => {
    const invite = { id: "i1", email: "dana@example.com", role: "viewer" as const, roleLabel: "Viewer", expiry: "6 days left", left: 0.9, canManage: false };
    const html = render(TeamView, team({ inviteRoles: [], invites: [invite] }));
    expect(html).not.toContain("Invite someone");
    expect(html).toContain("Invitations · 1");
    expect(html).toContain("dana@example.com");
  });
});

describe("AI access rows", () => {
  const props = { mcpUrl: "https://app.logbeam.io/api/mcp", userId: "u1", siteName: new Map([["s1", "Nexus"]]), lastUsed: () => "Never" };

  it("always shows the connector address, and an empty row until an app connects", () => {
    const html = render(ConnectedApps, { ...props, connections: [] });
    expect(html).toContain("Connector address");
    expect(html).toContain("https://app.logbeam.io/api/mcp");
    expect(html).toContain("No apps connected yet");
  });

  it("lists a connected app with its access, sites and a Disconnect menu", () => {
    const connection = {
      id: "g1",
      clientId: "c1",
      clientName: "Claude",
      clientRedirectUris: ["https://claude.ai/api/mcp/auth_callback"],
      workspaceId: "w1",
      userId: "u1",
      siteIds: ["s1"],
      scopes: ["analytics:read" as const],
      resource: props.mcpUrl,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      lastUsedAt: null,
      revokedAt: null,
    };
    const html = render(ConnectedApps, { ...props, connections: [connection] });
    expect(html).toContain("Read only · Nexus · Connected Dec 1, 2026 by you");
    expect(html).toContain("More actions for Claude");
    expect(html).not.toContain("No apps connected yet");
    expect(html).not.toContain("Not verified");
  });

  it("flags an app that calls itself Claude but returns somewhere else", () => {
    const connection = {
      id: "g2", clientId: "c2", clientName: "Claude", clientRedirectUris: ["https://claude-ai.evil.example/cb"],
      workspaceId: "w1", userId: "u2", siteIds: ["s1"], scopes: ["analytics:read" as const], resource: props.mcpUrl,
      createdAt: new Date("2026-12-01T00:00:00Z"), lastUsedAt: null, revokedAt: null,
    };
    const html = render(ConnectedApps, { ...props, connections: [connection] });
    expect(html).toContain("Not verified: returns to claude-ai.evil.example");
  });

  it("puts Revoke behind the token's ⋯ menu", () => {
    const html = render(RevokeMenu, { tokenId: "t1", name: "Claude on my laptop" });
    expect(html).toContain("Revoke token");
    expect(html).toContain('aria-label="More actions for Claude on my laptop"');
  });
});
