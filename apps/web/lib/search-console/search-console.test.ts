import { randomBytes } from "node:crypto";
import { createSecretBox } from "@logbeam/sites";
import { describe, expect, it, vi } from "vitest";
import { callbackTarget } from "./callback";
import { createGoogleClient, GOOGLE_ENDPOINTS, jwtPayload, queryBody, SEARCH_CONSOLE_SCOPE, type GoogleClient } from "./google";
import { pickProperty, propertyChoices, propertyHost, propertyLabel } from "./properties";
import { createSearchConsole } from "./service";
import { createOAuthState, readOAuthState, stateKey, STATE_TTL_MS } from "./state";
import { createMemorySearchConsoleStore } from "./stores";
import { GoogleApiError, type SearchConsoleProperty } from "./types";

const T0 = new Date("2026-12-10T12:00:00Z");
const KEY = stateKey(randomBytes(32));
const p = (url: string, permission = "siteOwner"): SearchConsoleProperty => ({ url, permission });

describe("OAuth state", () => {
  it("round-trips the site and person from the same browser", () => {
    const { state, nonce } = createOAuthState(KEY, { siteId: "s1", userId: "u1" }, T0);
    expect(readOAuthState(KEY, state, nonce, T0)).toEqual({ siteId: "s1", userId: "u1" });
  });

  it("refuses another browser, a changed state, another key and an old state", () => {
    const { state, nonce } = createOAuthState(KEY, { siteId: "s1", userId: "u1" }, T0);
    const other = createOAuthState(KEY, { siteId: "s1", userId: "u1" }, T0);
    expect(readOAuthState(KEY, state, other.nonce, T0)).toBeNull();
    expect(readOAuthState(KEY, state, undefined, T0)).toBeNull();
    const [body, mac] = state.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, "base64url").toString()), s: "s2" })).toString("base64url");
    expect(readOAuthState(KEY, `${forged}.${mac}`, nonce, T0)).toBeNull();
    expect(readOAuthState(stateKey(randomBytes(32)), state, nonce, T0)).toBeNull();
    expect(readOAuthState(KEY, state, nonce, new Date(T0.getTime() + STATE_TTL_MS + 1))).toBeNull();
    expect(readOAuthState(KEY, "nonsense", nonce, T0)).toBeNull();
    expect(readOAuthState(KEY, null, nonce, T0)).toBeNull();
  });
});

describe("properties", () => {
  it("picks the Domain property first, then the https root with or without www, then http", () => {
    expect(pickProperty("example.com", [p("https://example.com/"), p("sc-domain:example.com")])).toBe("sc-domain:example.com");
    expect(pickProperty("www.example.com", [p("http://example.com/"), p("https://www.example.com/")])).toBe("https://www.example.com/");
    expect(pickProperty("example.com", [p("http://www.example.com/")])).toBe("http://www.example.com/");
  });

  it("never picks another site, a sub-folder, a parent domain or a property it cannot read", () => {
    expect(pickProperty("example.com", [p("sc-domain:other.com"), p("https://example.com/blog/")])).toBeNull();
    expect(pickProperty("app.example.com", [p("sc-domain:example.com")])).toBeNull();
    expect(pickProperty("example.com", [p("sc-domain:example.com", "siteUnverifiedUser")])).toBeNull();
  });

  it("offers the site's own properties first, parent domains count, platform properties are left out", () => {
    const choices = propertyChoices("app.example.com", [
      p("sc-domain:zeta.com"),
      p("sc-domain:example.com"),
      p("https://app.example.com/"),
      p("sc-creator-profile:tiktok.com/user/xyz"),
      p("sc-domain:alpha.com", "siteUnverifiedUser"),
    ]);
    expect(choices).toEqual([
      { url: "https://app.example.com/", matches: true },
      { url: "sc-domain:example.com", matches: true },
      { url: "sc-domain:zeta.com", matches: false },
    ]);
  });

  it("names properties the way Search Console does", () => {
    expect(propertyLabel("sc-domain:example.com")).toEqual({ name: "example.com", kind: "Domain" });
    expect(propertyLabel("https://example.com/blog/")).toEqual({ name: "example.com/blog", kind: "URL prefix" });
    expect(propertyLabel("http://example.com/")).toEqual({ name: "http://example.com", kind: "URL prefix" });
    expect(propertyHost("https://www.Example.com/")).toBe("example.com");
    expect(propertyHost("sc-creator-profile:tiktok.com/user/xyz")).toBeNull();
  });
});

function fakeFetch(routes: Record<string, (init: RequestInit) => { status?: number; body: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    const route = Object.entries(routes).find(([k]) => u.startsWith(k));
    if (!route) return new Response("{}", { status: 404 });
    const r = route[1](init);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const idToken = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;

describe("Google client", () => {
  it("asks for read-only Search Console with a refresh token every time", () => {
    const g = createGoogleClient({ clientId: "cid", clientSecret: "sec" });
    const url = new URL(g.authorizeUrl({ state: "st", redirectUri: "https://logbeam.io/api/google/callback" }));
    expect(url.origin + url.pathname).toBe(GOOGLE_ENDPOINTS.auth);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "cid",
      redirect_uri: "https://logbeam.io/api/google/callback",
      response_type: "code",
      scope: `openid email ${SEARCH_CONSOLE_SCOPE}`,
      access_type: "offline",
      prompt: "consent",
      state: "st",
    });
  });

  it("trades a code for tokens, the account's address and whether Search Console was allowed", async () => {
    const { fn, calls } = fakeFetch({
      [GOOGLE_ENDPOINTS.token]: () => ({ body: { access_token: "ya29.a", expires_in: 3599, refresh_token: "1//r", scope: `openid ${SEARCH_CONSOLE_SCOPE}`, id_token: idToken({ email: "me@x.com" }) } }),
    });
    const g = createGoogleClient({ clientId: "cid", clientSecret: "sec", fetch: fn });
    const t = await g.exchangeCode("code1", "https://r/cb");
    expect(t).toMatchObject({ accessToken: "ya29.a", refreshToken: "1//r", email: "me@x.com", searchConsoleGranted: true });
    expect(Object.fromEntries(new URLSearchParams(String(calls[0]!.init.body)))).toEqual({ client_id: "cid", client_secret: "sec", grant_type: "authorization_code", code: "code1", redirect_uri: "https://r/cb" });
  });

  it("calls a refused refresh token revoked, and keeps tokens out of error text", async () => {
    const { fn } = fakeFetch({ [GOOGLE_ENDPOINTS.token]: () => ({ status: 400, body: { error: "invalid_grant", error_description: "Token has been expired or revoked: 1//abc.def" } }) });
    const err = await createGoogleClient({ clientId: "c", clientSecret: "s", fetch: fn }).refresh("1//abc").catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.kind).toBe("revoked");
    expect(err.message).not.toContain("1//abc");
  });

  it("lists properties and queries the AI scope with the property in the path", async () => {
    const { fn, calls } = fakeFetch({
      [`${GOOGLE_ENDPOINTS.webmasters}/sites/`]: (init) =>
        init.method === "POST" ? { body: { rows: [{ keys: ["2026-12-01"], clicks: 3, impressions: 90, ctr: 0.03 }], metadata: { first_incomplete_date: "2026-12-08" } } } : { body: {} },
      [`${GOOGLE_ENDPOINTS.webmasters}/sites`]: () => ({ body: { siteEntry: [{ siteUrl: "sc-domain:x.com", permissionLevel: "siteOwner" }, { bad: 1 }] } }),
    });
    const g = createGoogleClient({ clientId: "c", clientSecret: "s", fetch: fn });
    expect(await g.listProperties("tok")).toEqual([{ url: "sc-domain:x.com", permission: "siteOwner" }]);
    const r = await g.query("tok", "sc-domain:x.com", { startDate: "2026-12-01", endDate: "2026-12-09", dimensions: ["date"], scope: "generativeAi" });
    expect(r).toEqual({ rows: [{ keys: ["2026-12-01"], clicks: 3, impressions: 90 }], firstIncompleteDate: "2026-12-08" });
    expect(calls[1]!.url).toBe(`${GOOGLE_ENDPOINTS.webmasters}/sites/sc-domain%3Ax.com/searchAnalytics/query`);
    expect((calls[1]!.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(String(calls[1]!.init.body))).toMatchObject({ type: "web", scope: "generativeAi", dimensions: ["date"], dataState: "all" });
  });

  it("only sends the AI scope when asked, and filters as one AND group", () => {
    expect(queryBody({ startDate: "a", endDate: "b", dimensions: ["query"], scope: "overall" })).not.toHaveProperty("scope");
    expect(queryBody({ startDate: "a", endDate: "b", dimensions: ["query"], scope: "overall", filters: [{ dimension: "page", operator: "equals", expression: "https://x.com/" }] }).dimensionFilterGroups).toEqual([
      { groupType: "and", filters: [{ dimension: "page", operator: "equals", expression: "https://x.com/" }] },
    ]);
  });

  it("reads JWT claims defensively", () => {
    expect(jwtPayload(idToken({ email: "a@b.c" }))).toEqual({ email: "a@b.c" });
    expect(jwtPayload("x.%%%.y")).toEqual({});
    expect(jwtPayload(undefined)).toEqual({});
  });
});

function fakeGoogle(over: Partial<GoogleClient> = {}): GoogleClient & { revoked: string[] } {
  const revoked: string[] = [];
  return {
    revoked,
    authorizeUrl: ({ state, redirectUri }) => `https://google.test/auth?state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(redirectUri)}`,
    exchangeCode: async () => ({ accessToken: "at1", expiresAt: new Date(T0.getTime() + 3_600_000), refreshToken: "rt1", email: "me@x.com", searchConsoleGranted: true }),
    refresh: async () => ({ accessToken: "at2", expiresAt: new Date(T0.getTime() + 3_600_000) }),
    revoke: async (t) => {
      revoked.push(t);
    },
    listProperties: async () => [p("sc-domain:x.com"), p("sc-domain:other.com")],
    query: async () => ({ rows: [], firstIncompleteDate: null }),
    ...over,
  };
}

function setup(google: GoogleClient | null = fakeGoogle()) {
  const store = createMemorySearchConsoleStore();
  const secrets = randomBytes(32);
  const box = createSecretBox(secrets);
  const svc = createSearchConsole({ store, google, box, stateKey: stateKey(secrets), redirectUri: "https://logbeam.io/api/google/callback", now: () => T0 });
  return { store, box, svc };
}

async function connect(svc: ReturnType<typeof setup>["svc"], domain = "x.com") {
  const started = svc.start({ siteId: "s1", userId: "u1" })!;
  const state = new URL(started.url).searchParams.get("state");
  return svc.finish({ state, nonce: started.nonce, code: "c", error: null, userId: "u1", canEdit: async () => ({ domain }) });
}

describe("Search Console service", () => {
  it("is unavailable without a Google app or a secrets key", () => {
    expect(setup(null).svc.availability).toBe("no_google_app");
    expect(createSearchConsole({ store: createMemorySearchConsoleStore(), google: fakeGoogle(), box: null, stateKey: null, redirectUri: "" }).availability).toBe("no_secrets_key");
    expect(setup(null).svc.start({ siteId: "s1", userId: "u1" })).toBeNull();
  });

  it("connects, seals the refresh token and picks the matching property", async () => {
    const { svc, store, box } = setup();
    expect(await connect(svc)).toEqual({ ok: true, siteId: "s1", property: "sc-domain:x.com" });
    const row = store.rows.get("s1")!;
    expect(row).toMatchObject({ googleEmail: "me@x.com", property: "sc-domain:x.com", connectedBy: "u1", brokenAt: null });
    expect(row.refreshSealed).not.toContain("rt1");
    expect(box.open(row.refreshSealed)).toBe("rt1");
  });

  it("leaves the property for the person to pick when none matches", async () => {
    const { svc } = setup();
    expect(await connect(svc, "nomatch.com")).toEqual({ ok: true, siteId: "s1", property: null });
    expect(await svc.choose("s1", "sc-domain:unknown.com")).toMatchObject({ ok: false });
    expect(await svc.choose("s1", "sc-domain:other.com")).toEqual({ ok: true, value: "sc-domain:other.com" });
  });

  it("refuses a state from another person, a site they cannot edit, and a cancelled or narrowed consent", async () => {
    const { svc } = setup();
    const started = svc.start({ siteId: "s1", userId: "u1" })!;
    const state = new URL(started.url).searchParams.get("state");
    const base = { state, nonce: started.nonce, code: "c", error: null, userId: "u1", canEdit: async () => ({ domain: "x.com" }) };
    expect(await svc.finish({ ...base, userId: "u2" })).toEqual({ ok: false, siteId: null, reason: "invalid_state" });
    expect(await svc.finish({ ...base, canEdit: async () => null })).toEqual({ ok: false, siteId: null, reason: "invalid_state" });
    expect(await svc.finish({ ...base, code: null, error: "access_denied" })).toEqual({ ok: false, siteId: "s1", reason: "cancelled" });
    const google = fakeGoogle({ exchangeCode: async () => ({ accessToken: "a", expiresAt: T0, refreshToken: "rtx", email: "", searchConsoleGranted: false }) });
    const narrow = setup(google);
    expect(await connect(narrow.svc)).toEqual({ ok: false, siteId: "s1", reason: "scope" });
    expect(google.revoked).toEqual(["rtx"]);
    expect(await narrow.store.get("s1")).toBeNull();
  });

  it("reads with the cached token, refreshes once on a 401, and marks the site broken when Google refuses the refresh", async () => {
    const tokens: string[] = [];
    let refreshes = 0;
    const google = fakeGoogle({
      query: async (t) => {
        tokens.push(t);
        if (t === "at1") throw new GoogleApiError("expired", "revoked", 401);
        return { rows: [{ keys: ["q"], clicks: 1, impressions: 2, position: 3 }], firstIncompleteDate: null };
      },
      refresh: async () => {
        refreshes++;
        if (refreshes > 1) throw new GoogleApiError("revoked", "revoked", 400);
        return { accessToken: "at2", expiresAt: new Date(T0.getTime() + 3_600_000) };
      },
    });
    const { svc, store } = setup(google);
    await connect(svc);
    const a = await svc.analytics("s1");
    if (!a.ok) throw new Error(a.error);
    const q = { startDate: "2026-12-01", endDate: "2026-12-09", dimensions: ["query" as const], scope: "overall" as const };
    expect((await a.value.source.query(q)).rows).toHaveLength(1);
    expect(tokens).toEqual(["at1", "at2"]);
    // The same question again is answered from the cache; another one reuses the refreshed token.
    await a.value.source.query(q);
    await a.value.source.query({ ...q, startDate: "2026-12-02" });
    expect(tokens).toEqual(["at1", "at2", "at2"]);
    expect(refreshes).toBe(1);

    // Google refuses the token: the next 401 cannot be refreshed and the site is marked broken.
    google.query = async () => {
      throw new GoogleApiError("expired", "revoked", 401);
    };
    await expect(a.value.source.query({ ...q, startDate: "2026-12-03" })).rejects.toThrow();
    expect((await store.get("s1"))?.brokenAt).toEqual(T0);
    expect(await svc.analytics("s1")).toMatchObject({ ok: false, reason: "broken" });
    // Connecting again clears it.
    await connect(svc);
    expect((await svc.analytics("s1")).ok).toBe(true);
  });

  it("does not read before a property is picked, and disconnecting revokes and forgets", async () => {
    const google = fakeGoogle();
    const { svc, store } = setup(google);
    expect(await svc.analytics("s1")).toMatchObject({ ok: false, reason: "not_connected" });
    await connect(svc, "nomatch.com");
    expect(await svc.analytics("s1")).toMatchObject({ ok: false, reason: "not_connected" });
    expect(await svc.disconnect("s1")).toBe(true);
    expect(google.revoked).toEqual(["rt1"]);
    expect(await store.get("s1")).toBeNull();
    expect(await svc.disconnect("s1")).toBe(false);
  });

  it("sends people back to the site's settings with a note", () => {
    expect(callbackTarget({ ok: true, siteId: "s1", property: "sc-domain:x.com" })).toBe("/dashboard/s1/settings/search-console?google=connected");
    expect(callbackTarget({ ok: true, siteId: "s1", property: null })).toBe("/dashboard/s1/settings/search-console?google=pick");
    expect(callbackTarget({ ok: false, siteId: "s1", reason: "scope" })).toBe("/dashboard/s1/settings/search-console?google=scope");
    expect(callbackTarget({ ok: false, siteId: null, reason: "invalid_state" })).toBe("/dashboard");
  });
});
