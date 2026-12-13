import { WRITE_SCOPES, type TokenPrincipal, type WorkspaceDirectory } from "@logbeam/access-tokens";
import { isAllowedRedirectUri, redirectMatches } from "./redirect";
import { hashSecret, looksLikeSecret, newClientId, newId, newSecret, s256 } from "./secret";
import { OAUTH_ACCESS, OAUTH_SCOPES, type Connection, type OAuthAccess, type OAuthClient, type OAuthGrant, type OAuthScope, type OAuthStore, type StoredToken } from "./types";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const ACCESS_TTL_MS = 60 * 60 * 1000;
export const REFRESH_TTL_MS = 60 * 24 * 60 * 60 * 1000;
export const MAX_CONNECTIONS_PER_WORKSPACE = 50;

export interface OAuthServiceOptions {
  store: OAuthStore;
  directory: WorkspaceDirectory;
  /** The authorization server's issuer, e.g. https://logbeam.io (no trailing slash). */
  issuer: string;
  /** The MCP server URL tokens are issued for, e.g. https://logbeam.io/api/mcp. */
  resource: string;
  now?: () => Date;
}

/** A validated authorization request, ready for the consent page. */
export interface AuthorizeRequest {
  client: OAuthClient;
  redirectUri: string;
  state: string | null;
  codeChallenge: string;
  /** What the app asked for; the consent page preselects "write" when it asked for analytics:write. */
  requested: OAuthAccess;
}

/**
 * A bad request is always shown on LogBeam's own page and never sent back to the app's redirect URI.
 * Anyone can register a client (Dynamic Client Registration) with any https redirect URI, so sending
 * errors there without the user doing anything would turn /oauth/authorize into an open redirect
 * (RFC 9700 section 4.11.2). The browser only leaves LogBeam after a signed-in user presses Allow or Cancel.
 */
export type AuthorizeCheck = { ok: true; request: AuthorizeRequest } | { ok: false; show: string };

export type ApproveError = "no_sites" | "unknown_site" | "not_allowed" | "too_many";
export type ApproveResult = { ok: true; redirect: string } | { ok: false; error: ApproveError };

export type TokenErrorCode = "invalid_request" | "invalid_client" | "invalid_grant" | "unsupported_grant_type";
export interface TokenSuccess {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}
export type TokenResult = { ok: true; body: TokenSuccess } | { ok: false; status: 400 | 401; body: { error: TokenErrorCode; error_description: string } };

export type RegisterResult = { ok: true; body: Record<string, unknown> } | { ok: false; body: { error: "invalid_redirect_uri" | "invalid_client_metadata"; error_description: string } };

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

function withParams(uri: string, params: Record<string, string | null>): string {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== null) u.searchParams.set(k, v);
  return u.toString();
}

/**
 * The OAuth 2.1 authorization server for LogBeam's MCP endpoint: Dynamic Client Registration, the
 * authorization code flow with PKCE (S256 only), rotating refresh tokens and audience-bound access
 * tokens. Tokens act for the user who approved, for the sites they picked, and never do more than that
 * user can do now (the same rule as access tokens).
 */
export function createOAuthService(opts: OAuthServiceOptions) {
  const { store, directory } = opts;
  const now = opts.now ?? (() => new Date());
  const issuer = opts.issuer.replace(/\/+$/, "");
  const resource = opts.resource;
  const sameResource = (r: string) => r.replace(/\/+$/, "") === resource.replace(/\/+$/, "");

  const tokenError = (error: TokenErrorCode, description: string, status: 400 | 401 = 400): TokenResult => ({ ok: false, status, body: { error, error_description: description } });

  async function issue(grant: OAuthGrant): Promise<TokenSuccess> {
    const at = now().getTime();
    const access = newSecret("access");
    const refresh = newSecret("refresh");
    const base = { grantId: grant.id, usedAt: null, redirectUri: null, codeChallenge: null };
    await store.insertToken({ ...base, hash: hashSecret(access), kind: "access", expiresAt: new Date(at + ACCESS_TTL_MS) });
    await store.insertToken({ ...base, hash: hashSecret(refresh), kind: "refresh", expiresAt: new Date(at + REFRESH_TTL_MS) });
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_MS / 1000, refresh_token: refresh, scope: grant.scopes.join(" ") };
  }

  /** A grant still in force: not revoked and its user still in the workspace. */
  async function live(grantId: string): Promise<OAuthGrant | null> {
    const grant = await store.findGrant(grantId);
    if (!grant || grant.revokedAt) return null;
    return (await directory.memberAccess(grant.workspaceId, grant.userId)) ? grant : null;
  }

  /** Looks up a single-use secret (code or refresh token) and spends it. Reuse revokes the whole grant. */
  async function spend(secret: string, kind: "code" | "refresh", clientId: string): Promise<{ token: StoredToken; grant: OAuthGrant } | TokenResult> {
    const what = kind === "code" ? "authorization code" : "refresh token";
    if (!looksLikeSecret(secret, kind)) return tokenError("invalid_grant", `The ${what} is not valid.`);
    const hash = hashSecret(secret);
    const token = await store.findToken(hash);
    if (!token || token.kind !== kind) return tokenError("invalid_grant", `The ${what} is not valid.`);
    const grant = await store.findGrant(token.grantId);
    if (!grant || grant.clientId !== clientId) return tokenError("invalid_grant", `The ${what} was issued to another client.`);
    const at = now();
    if (token.usedAt || !(await store.markUsed(hash, at))) {
      // OAuth 2.1: a reused code or refresh token means it may have leaked, so everything from the grant stops.
      await store.revokeGrantById(grant.id, at);
      return tokenError("invalid_grant", `The ${what} was already used. Connect again.`);
    }
    if (token.expiresAt.getTime() <= at.getTime()) return tokenError("invalid_grant", `The ${what} has expired. Connect again.`);
    if (!(await live(grant.id))) return tokenError("invalid_grant", "This connection was removed. Connect again.");
    return { token, grant };
  }

  return {
    issuer,
    resource,

    /** RFC 8414 authorization server metadata. */
    authorizationServerMetadata() {
      return {
        issuer,
        authorization_endpoint: `${issuer}/oauth/authorize`,
        token_endpoint: `${issuer}/api/oauth/token`,
        registration_endpoint: `${issuer}/api/oauth/register`,
        response_types_supported: ["code"],
        response_modes_supported: ["query"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
        // offline_access is listed so clients ask for (and get) a refresh token; one is always issued.
        scopes_supported: [...OAUTH_SCOPES, "offline_access"],
        authorization_response_iss_parameter_supported: true,
        service_documentation: `${issuer}/settings/ai-access`,
      };
    },

    /** RFC 9728 protected resource metadata for the MCP endpoint. */
    protectedResourceMetadata() {
      return {
        resource,
        authorization_servers: [issuer],
        scopes_supported: [...OAUTH_SCOPES],
        bearer_methods_supported: ["header"],
        resource_name: "LogBeam Analytics",
        resource_documentation: `${issuer}/settings/ai-access`,
      };
    },

    /** Dynamic Client Registration (RFC 7591). Public clients only. */
    async register(body: unknown): Promise<RegisterResult> {
      const meta = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
      const bad = (description: string): RegisterResult => ({ ok: false, body: { error: "invalid_client_metadata", error_description: description } });
      if (!meta) return bad("Send the client metadata as a JSON object.");
      const uris = meta.redirect_uris;
      if (!Array.isArray(uris) || uris.length < 1 || uris.length > 10 || !uris.every((u) => typeof u === "string" && isAllowedRedirectUri(u))) {
        return { ok: false, body: { error: "invalid_redirect_uri", error_description: "Give 1 to 10 redirect_uris: https, http on localhost, or an app's own scheme, without fragments." } };
      }
      const method = meta.token_endpoint_auth_method ?? "none";
      if (method !== "none") return bad("Only public clients are supported: token_endpoint_auth_method must be none.");
      const grantTypes = meta.grant_types ?? ["authorization_code", "refresh_token"];
      if (!Array.isArray(grantTypes) || !grantTypes.every((g) => g === "authorization_code" || g === "refresh_token")) return bad("grant_types may only be authorization_code and refresh_token.");
      const responseTypes = meta.response_types ?? ["code"];
      if (!Array.isArray(responseTypes) || !responseTypes.every((r) => r === "code")) return bad("response_types may only be code.");
      const name = (str(meta.client_name) ?? "").trim().slice(0, 100) || "MCP client";
      const client: OAuthClient = { id: newClientId(), name, redirectUris: [...new Set(uris as string[])], createdAt: now() };
      await store.insertClient(client);
      return {
        ok: true,
        body: {
          client_id: client.id,
          client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
          client_name: client.name,
          redirect_uris: client.redirectUris,
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        },
      };
    },

    /** Checks the query of GET /oauth/authorize (or the same fields posted back by the consent form). */
    async checkAuthorize(params: Record<string, string | undefined>): Promise<AuthorizeCheck> {
      const clientId = params.client_id;
      const client = clientId ? await store.findClient(clientId) : null;
      if (!client) return { ok: false, show: "This app is not registered with LogBeam. Remove the connector in the app and add it again." };
      const redirectUri = params.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : undefined);
      if (!redirectUri || !redirectMatches(client.redirectUris, redirectUri)) return { ok: false, show: "The app sent a return address it did not register. Nothing was shared." };
      const state = params.state ?? null;
      const fail = (description: string): AuthorizeCheck => ({ ok: false, show: `The app sent a request LogBeam can't accept: ${description}` });
      if (params.response_type !== "code") return fail("only response_type=code is supported.");
      if (params.code_challenge_method !== "S256" || !params.code_challenge || !CHALLENGE.test(params.code_challenge)) return fail("PKCE with code_challenge_method=S256 is required.");
      if (params.resource !== undefined && !sameResource(params.resource)) return fail(`this server only issues tokens for ${resource}.`);
      const scopes = (params.scope ?? "").split(" ").filter(Boolean);
      return { ok: true, request: { client, redirectUri, state, codeChallenge: params.code_challenge, requested: scopes.includes("analytics:write") ? "write" : "read" } };
    },

    /** The user approved on the consent page. Returns where to send the browser, with the code. */
    async approve(request: AuthorizeRequest, input: { workspaceId: string; userId: string; siteIds: string[]; access: OAuthAccess }): Promise<ApproveResult> {
      const siteIds = [...new Set(input.siteIds)];
      if (siteIds.length === 0) return { ok: false, error: "no_sites" };
      const [owned, member, connections] = await Promise.all([directory.siteIds(input.workspaceId), directory.memberAccess(input.workspaceId, input.userId), store.listConnections(input.workspaceId)]);
      if (!member || (input.access === "write" && member !== "edit")) return { ok: false, error: "not_allowed" };
      const ownedSet = new Set(owned);
      if (siteIds.some((id) => !ownedSet.has(id))) return { ok: false, error: "unknown_site" };
      if (connections.length >= MAX_CONNECTIONS_PER_WORKSPACE) return { ok: false, error: "too_many" };
      const at = now();
      const grant: OAuthGrant = {
        id: newId(),
        clientId: request.client.id,
        workspaceId: input.workspaceId,
        userId: input.userId,
        siteIds,
        scopes: [...OAUTH_ACCESS[input.access]],
        resource,
        createdAt: at,
        lastUsedAt: null,
        revokedAt: null,
      };
      await store.insertGrant(grant);
      const code = newSecret("code");
      await store.insertToken({ hash: hashSecret(code), kind: "code", grantId: grant.id, expiresAt: new Date(at.getTime() + CODE_TTL_MS), usedAt: null, redirectUri: request.redirectUri, codeChallenge: request.codeChallenge });
      return { ok: true, redirect: withParams(request.redirectUri, { code, state: request.state, iss: issuer }) };
    },

    /** The user pressed Cancel. */
    deny(request: AuthorizeRequest): string {
      return withParams(request.redirectUri, { error: "access_denied", error_description: "The user did not allow access.", state: request.state, iss: issuer });
    },

    /** POST /api/oauth/token, form fields as sent. */
    async token(form: Record<string, string | undefined>): Promise<TokenResult> {
      const clientId = form.client_id;
      if (!clientId || !(await store.findClient(clientId))) return tokenError("invalid_client", "Unknown client_id.", 401);
      if (form.resource !== undefined && !sameResource(form.resource)) return tokenError("invalid_request", `This server only issues tokens for ${resource}.`);

      if (form.grant_type === "authorization_code") {
        if (!form.code || !form.code_verifier) return tokenError("invalid_request", "code and code_verifier are required.");
        if (!VERIFIER.test(form.code_verifier)) return tokenError("invalid_request", "code_verifier must be 43 to 128 characters.");
        const spent = await spend(form.code, "code", clientId);
        if ("ok" in spent) return spent;
        // OAuth 2.1 drops redirect_uri from the token request; when a client still sends it, it must match.
        if (form.redirect_uri !== undefined && spent.token.redirectUri !== form.redirect_uri) return tokenError("invalid_grant", "redirect_uri does not match the authorization request.");
        if (s256(form.code_verifier) !== spent.token.codeChallenge) {
          await store.revokeGrantById(spent.grant.id, now());
          return tokenError("invalid_grant", "code_verifier does not match the code_challenge.");
        }
        return { ok: true, body: await issue(spent.grant) };
      }

      if (form.grant_type === "refresh_token") {
        if (!form.refresh_token) return tokenError("invalid_request", "refresh_token is required.");
        const spent = await spend(form.refresh_token, "refresh", clientId);
        if ("ok" in spent) return spent;
        return { ok: true, body: await issue(spent.grant) };
      }

      return tokenError("unsupported_grant_type", "Use authorization_code or refresh_token.");
    },

    /**
     * Resolves a bearer OAuth access token to what it may do, or null. Like access tokens, sites deleted
     * since are dropped, and write scopes are dropped while the user who approved is a viewer.
     */
    async verifyAccessToken(secret: string): Promise<TokenPrincipal | null> {
      if (!looksLikeSecret(secret, "access")) return null;
      const token = await store.findToken(hashSecret(secret));
      const at = now();
      if (!token || token.kind !== "access" || token.expiresAt.getTime() <= at.getTime()) return null;
      const grant = await store.findGrant(token.grantId);
      if (!grant || grant.revokedAt || !sameResource(grant.resource)) return null;
      const [access, current] = await Promise.all([directory.memberAccess(grant.workspaceId, grant.userId), directory.siteIds(grant.workspaceId)]);
      if (!access) return null;
      const liveSites = new Set(current);
      await store.touchGrant(grant.id, at);
      return {
        tokenId: grant.id,
        workspaceId: grant.workspaceId,
        userId: grant.userId,
        siteIds: grant.siteIds.filter((id) => liveSites.has(id)),
        scopes: access === "edit" ? [...grant.scopes] : grant.scopes.filter((s) => !WRITE_SCOPES.includes(s)),
      };
    },

    listConnections(workspaceId: string): Promise<Connection[]> {
      return store.listConnections(workspaceId);
    },

    /** Daily housekeeping: expired tokens, and apps registered a week ago that nobody connected. */
    purge(): Promise<number> {
      return store.purge(new Date(now().getTime() - 7 * 24 * 60 * 60 * 1000));
    },

    /** Disconnects an app: its tokens stop working on the next request. */
    disconnect(workspaceId: string, grantId: string): Promise<boolean> {
      return store.revokeGrant(workspaceId, grantId, now());
    },
  };
}

export type OAuthService = ReturnType<typeof createOAuthService>;
export type { OAuthScope };
