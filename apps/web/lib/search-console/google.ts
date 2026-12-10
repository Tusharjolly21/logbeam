import { GoogleApiError, type SearchConsoleProperty, type SearchQuery, type SearchResult } from "./types";

/** Where Google's OAuth and Search Console APIs live. Overridable for local end-to-end runs against a fake Google. */
export interface GoogleEndpoints {
  auth: string;
  token: string;
  revoke: string;
  /** Search Console API v3 base, without a trailing slash. */
  webmasters: string;
}

export const GOOGLE_ENDPOINTS: GoogleEndpoints = {
  auth: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  revoke: "https://oauth2.googleapis.com/revoke",
  webmasters: "https://www.googleapis.com/webmasters/v3",
};

/** Read-only Search Console, plus the account's address so the settings page can say whose access a site uses. */
export const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GOOGLE_SCOPES = ["openid", "email", SEARCH_CONSOLE_SCOPE] as const;

export interface GoogleTokens {
  accessToken: string;
  expiresAt: Date;
}

export interface GrantedTokens extends GoogleTokens {
  refreshToken: string;
  /** The account's address from the ID token, or "" when Google sent none. */
  email: string;
  /** False when the person unticked Search Console on Google's consent screen. */
  searchConsoleGranted: boolean;
}

export interface GoogleClient {
  authorizeUrl(input: { state: string; redirectUri: string }): string;
  exchangeCode(code: string, redirectUri: string): Promise<GrantedTokens>;
  refresh(refreshToken: string): Promise<GoogleTokens>;
  /** Best effort: Google forgets the grant, so the account no longer lists LogBeam. */
  revoke(token: string): Promise<void>;
  listProperties(accessToken: string): Promise<SearchConsoleProperty[]>;
  query(accessToken: string, property: string, q: SearchQuery): Promise<SearchResult>;
}

export interface GoogleClientOptions {
  clientId: string;
  clientSecret: string;
  endpoints?: GoogleEndpoints;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** The payload of a JWT, unverified: only used on an ID token that came straight from Google's token endpoint over TLS. */
export function jwtPayload(token: string | undefined): Record<string, unknown> {
  const part = token?.split(".")[1];
  if (!part) return {};
  try {
    const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await res.json();
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Google's error text, without anything that could be a token. */
function googleMessage(body: Record<string, unknown>, fallback: string): string {
  const err = body.error;
  const text =
    typeof err === "object" && err && typeof (err as { message?: unknown }).message === "string"
      ? (err as { message: string }).message
      : typeof body.error_description === "string"
        ? body.error_description
        : typeof err === "string"
          ? err
          : fallback;
  return text.replace(/ya29\.[\w.-]+|1\/\/[\w.-]+/g, "[token]").slice(0, 300);
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** The searchAnalytics.query body for one query. Always "web" search; the AI scope is only sent when asked for. */
export function queryBody(q: SearchQuery): Record<string, unknown> {
  return {
    startDate: q.startDate,
    endDate: q.endDate,
    type: "web",
    ...(q.scope === "generativeAi" ? { scope: "generativeAi" } : {}),
    dimensions: q.dimensions,
    ...(q.filters?.length ? { dimensionFilterGroups: [{ groupType: "and", filters: q.filters }] } : {}),
    rowLimit: q.rowLimit ?? 1000,
    // Include the last days Google is still filling in, like Search Console's own charts.
    dataState: "all",
  };
}

/** Google's REST calls, with plain fetch so it runs on Node and on Cloudflare Workers alike. */
export function createGoogleClient({ clientId, clientSecret, endpoints = GOOGLE_ENDPOINTS, fetch: fetchImpl = fetch, timeoutMs = 15_000 }: GoogleClientOptions): GoogleClient {
  const call = (url: string, init: RequestInit) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });

  async function token(params: Record<string, string>): Promise<Record<string, unknown>> {
    const res = await call(endpoints.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      // invalid_grant: the refresh token was revoked or expired, or the code was used already.
      const kind = body.error === "invalid_grant" ? "revoked" : "failed";
      throw new GoogleApiError(googleMessage(body, `Google answered ${res.status}`), kind, res.status);
    }
    return body;
  }

  const tokens = (body: Record<string, unknown>): GoogleTokens => {
    if (typeof body.access_token !== "string") throw new GoogleApiError("Google sent no access token", "failed", 502);
    return { accessToken: body.access_token, expiresAt: new Date(Date.now() + Math.max(60, num(body.expires_in) || 3600) * 1000) };
  };

  async function api(accessToken: string, path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const res = await call(`${endpoints.webmasters}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${accessToken}`, "content-type": "application/json" } });
    const body = await readJson(res);
    if (res.ok) return body;
    const kind = res.status === 401 ? "revoked" : res.status === 403 ? "forbidden" : "failed";
    throw new GoogleApiError(googleMessage(body, `Search Console answered ${res.status}`), kind, res.status);
  }

  return {
    authorizeUrl({ state, redirectUri }) {
      const url = new URL(endpoints.auth);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: GOOGLE_SCOPES.join(" "),
        // offline + consent: Google sends a refresh token every time, also to an account that connected before.
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "true",
        state,
      }).toString();
      return url.toString();
    },

    async exchangeCode(code, redirectUri) {
      const body = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
      if (typeof body.refresh_token !== "string") throw new GoogleApiError("Google sent no refresh token", "failed", 502);
      const claims = jwtPayload(typeof body.id_token === "string" ? body.id_token : undefined);
      const scopes = typeof body.scope === "string" ? body.scope.split(" ") : [];
      return {
        ...tokens(body),
        refreshToken: body.refresh_token,
        email: typeof claims.email === "string" ? claims.email.slice(0, 320) : "",
        searchConsoleGranted: scopes.includes(SEARCH_CONSOLE_SCOPE),
      };
    },

    async refresh(refreshToken) {
      return tokens(await token({ grant_type: "refresh_token", refresh_token: refreshToken }));
    },

    async revoke(t) {
      try {
        await call(endpoints.revoke, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: t }) });
      } catch {
        // The connection is removed on our side either way; the person can also remove LogBeam in their Google account.
      }
    },

    async listProperties(accessToken) {
      const body = await api(accessToken, "/sites");
      const entries = Array.isArray(body.siteEntry) ? body.siteEntry : [];
      return entries
        .filter((e): e is { siteUrl: string; permissionLevel?: unknown } => !!e && typeof (e as { siteUrl?: unknown }).siteUrl === "string")
        .map((e) => ({ url: e.siteUrl, permission: typeof e.permissionLevel === "string" ? e.permissionLevel : "" }));
    },

    async query(accessToken, property, q) {
      const body = await api(accessToken, `/sites/${encodeURIComponent(property)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify(queryBody(q)) });
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const meta = (body.metadata ?? {}) as Record<string, unknown>;
      const incomplete = meta.firstIncompleteDate ?? meta.first_incomplete_date;
      return {
        rows: rows.map((r: Record<string, unknown>) => ({
          keys: Array.isArray(r.keys) ? r.keys.map(String) : [],
          clicks: num(r.clicks),
          impressions: num(r.impressions),
          ...(typeof r.position === "number" ? { position: r.position } : {}),
        })),
        firstIncompleteDate: typeof incomplete === "string" ? incomplete.slice(0, 10) : null,
      };
    },
  };
}
