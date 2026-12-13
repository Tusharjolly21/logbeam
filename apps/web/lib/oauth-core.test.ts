import type { WorkspaceDirectory } from "@logbeam/access-tokens";
import type { Limiter } from "@logbeam/auth";
import { createOAuthService, MemoryOAuthStore, s256 } from "@logbeam/oauth";
import { describe, expect, it, vi } from "vitest";
import { createAuthenticator } from "./mcp-core";
import { createOAuthFromEnv, handleRegister, handleToken, metadataResponse, preflight, resourceMetadataUrl } from "./oauth-core";

const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const RESOURCE = "https://app.logbeam.io/api/mcp";
const VERIFIER = "v".repeat(50);

const directory: WorkspaceDirectory = {
  siteIds: async () => ["s1"],
  memberAccess: async (_w, u) => (u === "u1" ? "edit" : null),
};

function service() {
  return createOAuthService({ store: new MemoryOAuthStore(), directory, issuer: "https://app.logbeam.io", resource: RESOURCE });
}

function limiter(allowed = true): Limiter & { fail: ReturnType<typeof vi.fn> } {
  return { take: async () => allowed, allow: async () => allowed, fail: vi.fn(async () => {}), reset: async () => {} };
}

const post = (body: string, type = "application/json") => new Request("https://app.logbeam.io/x", { method: "POST", headers: { "content-type": type }, body });

async function register(oauth = service()) {
  const res = await handleRegister(post(JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] })), { oauth, limiter: limiter(), ip: "1.2.3.4" });
  return { oauth, res, clientId: ((await res.json()) as { client_id: string }).client_id };
}

/** Registers, approves for u1, and returns a code ready to redeem. */
async function codeFor(oauth = service()) {
  const { clientId } = await register(oauth);
  const check = await oauth.checkAuthorize({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: s256(VERIFIER), code_challenge_method: "S256", state: "st", resource: RESOURCE });
  if (!check.ok) throw new Error("authorize");
  const approved = await oauth.approve(check.request, { workspaceId: "w1", userId: "u1", siteIds: ["s1"], access: "read" });
  if (!approved.ok) throw new Error(approved.error);
  return { oauth, clientId, code: new URL(approved.redirect).searchParams.get("code")! };
}

describe("env wiring", () => {
  it("points the resource metadata at the public app address", () => {
    expect(resourceMetadataUrl({ LOGBEAM_APP_URL: "https://logbeam.example/" })).toBe("https://logbeam.example/.well-known/oauth-protected-resource/api/mcp");
  });
  it("needs a database, or demo mode", () => {
    expect(() => createOAuthFromEnv(directory, {})).toThrow(/DATABASE_URL/);
    const demo = createOAuthFromEnv(directory, { LOGBEAM_DEMO_DATA: "1", LOGBEAM_APP_URL: "https://logbeam.example" });
    expect(demo.protectedResourceMetadata().resource).toBe("https://logbeam.example/api/mcp");
    expect(demo.authorizationServerMetadata().issuer).toBe("https://logbeam.example");
  });
});

describe("discovery responses", () => {
  it("are public, cacheable and open to any origin", async () => {
    const res = metadataResponse({ a: 1 });
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cache-control")).toContain("max-age");
    expect(await res.json()).toEqual({ a: 1 });
    expect(preflight().status).toBe(204);
  });
});

describe("POST /api/oauth/register", () => {
  it("registers a client and counts the attempt", async () => {
    const lim = limiter();
    const res = await handleRegister(post(JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] })), { oauth: service(), limiter: lim, ip: "1.2.3.4" });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.client_id).toMatch(/^lbc_/);
    expect(body.token_endpoint_auth_method).toBe("none");
    expect(lim.fail).toHaveBeenCalledWith("1.2.3.4");
  });
  it("refuses bad metadata and bodies that are not JSON", async () => {
    const bad = await handleRegister(post(JSON.stringify({ redirect_uris: ["http://evil.example/cb"] })), { oauth: service(), limiter: limiter(), ip: "x" });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toBe("invalid_redirect_uri");
    const notJson = await handleRegister(post("{"), { oauth: service(), limiter: limiter(), ip: "x" });
    expect(notJson.status).toBe(400);
  });
  it("rate limits by address", async () => {
    const register = vi.fn();
    const res = await handleRegister(post("{}"), { oauth: { register }, limiter: limiter(false), ip: "x" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("3600");
    expect(register).not.toHaveBeenCalled();
  });
});

describe("POST /api/oauth/token", () => {
  it("redeems a code sent form-encoded, as RFC 6749 says", async () => {
    const { oauth, clientId, code } = await codeFor();
    const body = new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT, resource: RESOURCE });
    const res = await handleToken(post(body.toString(), "application/x-www-form-urlencoded"), { oauth });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const tokens = (await res.json()) as Record<string, unknown>;
    expect(tokens.token_type).toBe("Bearer");
    expect(tokens.access_token).toMatch(/^lb_oat_/);
    expect(tokens.refresh_token).toMatch(/^lb_ort_/);
  });
  it("accepts JSON too, and ignores non-string fields", async () => {
    const { oauth, clientId, code } = await codeFor();
    const res = await handleToken(post(JSON.stringify({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, extra: 5 })), { oauth });
    expect(res.status).toBe(200);
  });
  it("maps failures to OAuth error bodies", async () => {
    const { oauth, clientId, code } = await codeFor();
    const wrong = await handleToken(post(JSON.stringify({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: "w".repeat(50) })), { oauth });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: string }).error).toBe("invalid_grant");
    const broken = await handleToken(post("{", "application/json"), { oauth });
    expect(broken.status).toBe(400);
    expect(((await broken.json()) as { error: string }).error).toBe("invalid_request");
  });
});

describe("MCP authentication", () => {
  it("sends lb_oat_ tokens to OAuth and the rest to pasted access tokens", async () => {
    const { oauth, clientId, code } = await codeFor();
    const res = await handleToken(post(JSON.stringify({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER })), { oauth });
    const { access_token } = (await res.json()) as { access_token: string };
    const pasted = { verify: vi.fn(async () => ({ tokenId: "t1", workspaceId: "w1", siteIds: ["s1"], scopes: ["read" as const] })) };
    const auth = createAuthenticator(pasted as never, oauth);

    const viaOAuth = await auth.verify(access_token);
    expect(viaOAuth).toMatchObject({ workspaceId: "w1", siteIds: ["s1"] });
    expect(pasted.verify).not.toHaveBeenCalled();

    expect(await auth.verify("lb_at_something")).toMatchObject({ tokenId: "t1" });
    expect(pasted.verify).toHaveBeenCalledTimes(1);
    expect(await auth.verify("lb_oat_forged")).toBeNull();
  });
});
