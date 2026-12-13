import type { MemberAccess, WorkspaceDirectory } from "@logbeam/access-tokens";
import { describe, expect, it } from "vitest";
import { isAllowedRedirectUri, redirectLabel, redirectMatches, redirectTarget } from "./redirect";
import { s256 } from "./secret";
import { ACCESS_TTL_MS, CODE_TTL_MS, createOAuthService, MAX_CONNECTIONS_PER_WORKSPACE, REFRESH_TTL_MS } from "./service";
import { MemoryOAuthStore } from "./memory-store";

const ISSUER = "https://logbeam.io";
const RESOURCE = "https://logbeam.io/api/mcp";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(50);

function setup() {
  let t = new Date("2026-12-08T10:00:00Z").getTime();
  const members = new Map<string, MemberAccess>([["w1:u1", "edit"], ["w1:viewer", "view"]]);
  const sites = new Map<string, string[]>([["w1", ["s1", "s2"]]]);
  const directory: WorkspaceDirectory = {
    siteIds: async (w) => sites.get(w) ?? [],
    memberAccess: async (w, u) => members.get(`${w}:${u}`) ?? null,
  };
  const store = new MemoryOAuthStore();
  const oauth = createOAuthService({ store, directory, issuer: `${ISSUER}/`, resource: RESOURCE, now: () => new Date(t) });
  return { oauth, store, members, sites, advance: (ms: number) => void (t += ms) };
}

async function registered(s: ReturnType<typeof setup>, redirect = REDIRECT) {
  const r = await s.oauth.register({ client_name: "Claude", redirect_uris: [redirect] });
  if (!r.ok) throw new Error(JSON.stringify(r.body));
  return r.body.client_id as string;
}

function authorizeParams(clientId: string, extra: Record<string, string> = {}) {
  return { response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: s256(VERIFIER), code_challenge_method: "S256", state: "xyz", resource: RESOURCE, scope: "analytics:read offline_access", ...extra };
}

/** Registers, approves for u1 and redeems the code. */
async function connected(s: ReturnType<typeof setup>, access: "read" | "write" = "read", userId = "u1") {
  const clientId = await registered(s);
  const check = await s.oauth.checkAuthorize(authorizeParams(clientId));
  if (!check.ok) throw new Error("authorize");
  const approved = await s.oauth.approve(check.request, { workspaceId: "w1", userId, siteIds: ["s1"], access });
  if (!approved.ok) throw new Error(approved.error);
  const code = new URL(approved.redirect).searchParams.get("code")!;
  const tokens = await s.oauth.token({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT, resource: RESOURCE });
  if (!tokens.ok) throw new Error(JSON.stringify(tokens.body));
  return { clientId, code, ...tokens.body };
}

describe("redirect URIs", () => {
  it("allows https, http on loopback and app schemes; refuses the rest", () => {
    for (const ok of [REDIRECT, "http://localhost:3333/callback", "http://127.0.0.1/cb", "cursor://anysphere.cursor-retrieval/oauth/callback", "com.example.app:/cb"]) expect(isAllowedRedirectUri(ok), ok).toBe(true);
    for (const bad of ["http://evil.example/cb", "javascript:alert(1)", "data:text/html,x", "https://claude.ai/cb#frag", "https://user:pw@claude.ai/cb", "not a url", "file:///etc/passwd"]) expect(isAllowedRedirectUri(bad), bad).toBe(false);
  });
  it("matches exactly, except the port of a loopback address", () => {
    expect(redirectMatches([REDIRECT], REDIRECT)).toBe(true);
    expect(redirectMatches([REDIRECT], `${REDIRECT}/x`)).toBe(false);
    expect(redirectMatches(["http://localhost/callback"], "http://localhost:51234/callback")).toBe(true);
    expect(redirectMatches(["http://localhost:1/callback"], "http://localhost:2/other")).toBe(false);
    expect(redirectMatches(["https://a.example:1/cb"], "https://a.example:2/cb")).toBe(false);
  });
  it("labels where the code goes", () => {
    expect(redirectLabel(REDIRECT)).toBe("claude.ai");
    expect(redirectLabel("cursor://anysphere.cursor-retrieval/oauth")).toBe("cursor://anysphere.cursor-retrieval/oauth");
    expect(redirectLabel("com.evil.app:/steal?x=1")).toBe("com.evil.app:/steal?x=1");
  });
  it("tells a website apart from an app on the user's own computer", () => {
    expect(redirectTarget(REDIRECT)).toEqual({ kind: "web", host: "claude.ai" });
    expect(redirectTarget("https://Claude.AI./cb")).toEqual({ kind: "web", host: "claude.ai" });
    expect(redirectTarget("http://localhost:3333/callback")).toEqual({ kind: "device" });
    expect(redirectTarget("cursor://anysphere.cursor-retrieval/oauth")).toEqual({ kind: "device" });
    expect(redirectTarget("http://evil.example/cb")).toBeNull();
    expect(redirectTarget("javascript:alert(1)")).toBeNull();
  });
});

describe("metadata", () => {
  it("advertises PKCE S256, public clients, registration and the MCP resource", () => {
    const s = setup();
    const as = s.oauth.authorizationServerMetadata();
    expect(as).toMatchObject({ issuer: ISSUER, registration_endpoint: `${ISSUER}/api/oauth/register`, code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"] });
    expect(as.scopes_supported).toContain("offline_access");
    expect(s.oauth.protectedResourceMetadata()).toMatchObject({ resource: RESOURCE, authorization_servers: [ISSUER] });
    expect(s.oauth.protectedResourceMetadata().scopes_supported).not.toContain("offline_access");
  });
});

describe("register", () => {
  it("registers a public client", async () => {
    const r = await setup().oauth.register({ client_name: "Claude", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" });
    expect(r.ok && r.body).toMatchObject({ client_name: "Claude", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" });
  });
  it("refuses bad metadata", async () => {
    const { oauth } = setup();
    expect((await oauth.register(null)).ok).toBe(false);
    expect((await oauth.register({ redirect_uris: [] })).body).toMatchObject({ error: "invalid_redirect_uri" });
    expect((await oauth.register({ redirect_uris: ["http://evil.example/cb"] })).body).toMatchObject({ error: "invalid_redirect_uri" });
    expect((await oauth.register({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "client_secret_basic" })).body).toMatchObject({ error: "invalid_client_metadata" });
    expect((await oauth.register({ redirect_uris: [REDIRECT], grant_types: ["client_credentials"] })).body).toMatchObject({ error: "invalid_client_metadata" });
  });
});

describe("authorize", () => {
  it("never redirects for an unknown client or an unregistered redirect URI", async () => {
    const s = setup();
    const clientId = await registered(s);
    expect(await s.oauth.checkAuthorize(authorizeParams("lbc_nope"))).toMatchObject({ ok: false, show: expect.any(String) });
    expect(await s.oauth.checkAuthorize(authorizeParams(clientId, { redirect_uri: "https://evil.example/cb" }))).toMatchObject({ ok: false, show: expect.any(String) });
  });
  it("shows other problems on LogBeam's page and never redirects to the app's address", async () => {
    const s = setup();
    const clientId = await registered(s);
    for (const [extra, says] of [
      [{ code_challenge_method: "plain" }, /PKCE/],
      [{ code_challenge: "short" }, /PKCE/],
      [{ response_type: "token" }, /response_type=code/],
      [{ resource: "https://other.example/mcp" }, /only issues tokens/],
    ] as const) {
      const r = await s.oauth.checkAuthorize(authorizeParams(clientId, extra));
      expect(r).toEqual({ ok: false, show: expect.stringMatching(says) });
      expect(JSON.stringify(r)).not.toContain(REDIRECT);
    }
  });
  it("preselects write access when the app asked for it, and accepts a trailing slash on the resource", async () => {
    const s = setup();
    const clientId = await registered(s);
    const r = await s.oauth.checkAuthorize(authorizeParams(clientId, { scope: "analytics:read analytics:write", resource: `${RESOURCE}/` }));
    expect(r.ok && r.request.requested).toBe("write");
  });
  it("sends a denial back to the app", async () => {
    const s = setup();
    const r = await s.oauth.checkAuthorize(authorizeParams(await registered(s)));
    if (!r.ok) throw new Error();
    expect(new URL(s.oauth.deny(r.request)).searchParams.get("error")).toBe("access_denied");
  });
  it("checks the sites and what the user may grant", async () => {
    const s = setup();
    const r = await s.oauth.checkAuthorize(authorizeParams(await registered(s)));
    if (!r.ok) throw new Error();
    const approve = (input: Partial<Parameters<typeof s.oauth.approve>[1]>) => s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read", ...input });
    expect(await approve({ siteIds: [] })).toEqual({ ok: false, error: "no_sites" });
    expect(await approve({ siteIds: ["s9"] })).toEqual({ ok: false, error: "unknown_site" });
    expect(await approve({ userId: "viewer", access: "write" })).toEqual({ ok: false, error: "not_allowed" });
    expect(await approve({ userId: "stranger" })).toEqual({ ok: false, error: "not_allowed" });
    expect((await approve({ userId: "viewer" })).ok).toBe(true);
  });
  it("limits connections per workspace", async () => {
    const s = setup();
    const clientId = await registered(s);
    const r = await s.oauth.checkAuthorize(authorizeParams(clientId));
    if (!r.ok) throw new Error();
    for (let i = 0; i < MAX_CONNECTIONS_PER_WORKSPACE; i++) {
      const a = await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" });
      if (!a.ok) throw new Error(a.error);
      const code = new URL(a.redirect).searchParams.get("code")!;
      expect((await s.oauth.token({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER })).ok).toBe(true);
    }
    expect(await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" })).toEqual({ ok: false, error: "too_many" });
  });
  it("does not count approvals whose code was never redeemed, so they cannot fill the limit", async () => {
    const s = setup();
    const r = await s.oauth.checkAuthorize(authorizeParams(await registered(s)));
    if (!r.ok) throw new Error();
    for (let i = 0; i < MAX_CONNECTIONS_PER_WORKSPACE + 5; i++) await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" });
    expect(await s.oauth.listConnections("w1")).toEqual([]);
    expect((await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" })).ok).toBe(true);
  });
});

describe("token", () => {
  it("exchanges a code for an hour-long access token and a refresh token", async () => {
    const s = setup();
    const t = await connected(s);
    expect(t.access_token).toMatch(/^lb_oat_/);
    expect(t.refresh_token).toMatch(/^lb_ort_/);
    expect(t.expires_in).toBe(ACCESS_TTL_MS / 1000);
    expect(t.scope).toBe("analytics:read");
    expect(await s.oauth.verifyAccessToken(t.access_token)).toMatchObject({ workspaceId: "w1", userId: "u1", siteIds: ["s1"], scopes: ["analytics:read"] });
  });

  it("refuses a wrong verifier, client, redirect or resource", async () => {
    for (const [patch, error] of [
      [{ code_verifier: "w".repeat(50) }, "invalid_grant"],
      [{ redirect_uri: "https://claude.ai/other" }, "invalid_grant"],
      [{ resource: "https://other.example/mcp" }, "invalid_request"],
      [{ client_id: "lbc_unknown" }, "invalid_client"],
      [{ code_verifier: "short" }, "invalid_request"],
      [{ grant_type: "password" }, "unsupported_grant_type"],
    ] as const) {
      const s = setup();
      const clientId = await registered(s);
      const r = await s.oauth.checkAuthorize(authorizeParams(clientId));
      if (!r.ok) throw new Error();
      const a = await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" });
      if (!a.ok) throw new Error();
      const code = new URL(a.redirect).searchParams.get("code")!;
      const res = await s.oauth.token(Object.assign({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT }, patch));
      expect(res.ok ? "ok" : res.body.error, JSON.stringify(patch)).toBe(error);
    }
  });

  it("refuses a code issued to another client", async () => {
    const s = setup();
    const t = await connected(s);
    const other = await registered(s);
    const r = await s.oauth.token({ grant_type: "refresh_token", client_id: other, refresh_token: t.refresh_token });
    expect(!r.ok && r.body.error).toBe("invalid_grant");
  });

  it("revokes everything when a code is used twice", async () => {
    const s = setup();
    const t = await connected(s);
    const again = await s.oauth.token({ grant_type: "authorization_code", client_id: t.clientId, code: t.code, code_verifier: VERIFIER, redirect_uri: REDIRECT });
    expect(!again.ok && again.body.error).toBe("invalid_grant");
    expect(await s.oauth.verifyAccessToken(t.access_token)).toBeNull();
  });

  it("expires codes after ten minutes", async () => {
    const s = setup();
    const clientId = await registered(s);
    const r = await s.oauth.checkAuthorize(authorizeParams(clientId));
    if (!r.ok) throw new Error();
    const a = await s.oauth.approve(r.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" });
    if (!a.ok) throw new Error();
    s.advance(CODE_TTL_MS + 1);
    const res = await s.oauth.token({ grant_type: "authorization_code", client_id: clientId, code: new URL(a.redirect).searchParams.get("code")!, code_verifier: VERIFIER });
    expect(!res.ok && res.body.error_description).toMatch(/expired/);
  });

  it("rotates refresh tokens and revokes the connection when an old one comes back", async () => {
    const s = setup();
    const t = await connected(s);
    const next = await s.oauth.token({ grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.refresh_token });
    if (!next.ok) throw new Error(JSON.stringify(next.body));
    expect(next.body.refresh_token).not.toBe(t.refresh_token);
    expect(await s.oauth.verifyAccessToken(next.body.access_token)).not.toBeNull();
    const replay = await s.oauth.token({ grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.refresh_token });
    expect(!replay.ok && replay.body.error).toBe("invalid_grant");
    expect(await s.oauth.verifyAccessToken(next.body.access_token)).toBeNull();
  });

  it("expires access tokens after an hour and refresh tokens after 60 days", async () => {
    const s = setup();
    const t = await connected(s);
    s.advance(ACCESS_TTL_MS);
    expect(await s.oauth.verifyAccessToken(t.access_token)).toBeNull();
    s.advance(REFRESH_TTL_MS);
    const r = await s.oauth.token({ grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.refresh_token });
    expect(!r.ok && r.body.error).toBe("invalid_grant");
  });
});

describe("verifyAccessToken", () => {
  it("never does more than the user can do now", async () => {
    const s = setup();
    const t = await connected(s, "write");
    expect((await s.oauth.verifyAccessToken(t.access_token))?.scopes).toEqual(["analytics:read", "analytics:write"]);
    s.members.set("w1:u1", "view");
    expect((await s.oauth.verifyAccessToken(t.access_token))?.scopes).toEqual(["analytics:read"]);
    s.sites.set("w1", ["s2"]);
    expect((await s.oauth.verifyAccessToken(t.access_token))?.siteIds).toEqual([]);
    s.members.delete("w1:u1");
    expect(await s.oauth.verifyAccessToken(t.access_token)).toBeNull();
    const refresh = await s.oauth.token({ grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.refresh_token });
    expect(!refresh.ok && refresh.body.error).toBe("invalid_grant");
  });

  it("refuses access tokens (lb_at_), malformed and unknown ones", async () => {
    const s = setup();
    expect(await s.oauth.verifyAccessToken("lb_at_" + "a".repeat(43))).toBeNull();
    expect(await s.oauth.verifyAccessToken("lb_oat_" + "a".repeat(43))).toBeNull();
    expect(await s.oauth.verifyAccessToken("nonsense")).toBeNull();
  });

  it("stops working once the app is disconnected, and only the workspace can disconnect it", async () => {
    const s = setup();
    const t = await connected(s);
    const [conn] = await s.oauth.listConnections("w1");
    expect(conn).toMatchObject({ clientName: "Claude", clientRedirectUris: [REDIRECT], siteIds: ["s1"] });
    expect(await s.oauth.disconnect("w2", conn!.id)).toBe(false);
    expect(await s.oauth.disconnect("w1", conn!.id)).toBe(true);
    expect(await s.oauth.verifyAccessToken(t.access_token)).toBeNull();
    expect(await s.oauth.listConnections("w1")).toEqual([]);
  });
});

describe("purge", () => {
  it("drops long-expired tokens and apps nobody connected", async () => {
    const s = setup();
    await connected(s);
    await registered(s);
    s.advance(REFRESH_TTL_MS + 8 * 24 * 60 * 60 * 1000);
    expect(await s.oauth.purge()).toBe(4); // code, access, refresh, unused client
    expect(s.store.clients.size).toBe(1);
  });
});
