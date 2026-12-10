import type { SecretBox } from "@logbeam/sites";
import { cached, createResultCache, type ResultCache } from "./cache";
import type { GoogleClient } from "./google";
import { pickProperty, readable } from "./properties";
import { createOAuthState, readOAuthState, type OAuthIntent } from "./state";
import { GoogleApiError, type SearchAnalytics, type SearchConsoleConnection, type SearchConsoleProperty, type SearchConsoleStore } from "./types";

/**
 * Whether sites can connect Search Console on this server: it needs a Google OAuth app (GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET) and LOGBEAM_SECRETS_KEY to seal the tokens.
 */
export type Availability = "ready" | "no_google_app" | "no_secrets_key";

export interface SearchConsoleDeps {
  store: SearchConsoleStore;
  /** Null when the server has no Google OAuth app. */
  google: GoogleClient | null;
  /** Null when LOGBEAM_SECRETS_KEY is not set. */
  box: SecretBox | null;
  /** Signs the OAuth state; null with box. */
  stateKey: Buffer | null;
  /** The one callback address registered with Google: <app>/api/google/callback. */
  redirectUri: string;
  now?: () => Date;
  /** Google's answers, reused for a few minutes. */
  cache?: ResultCache;
}

export type FinishResult =
  | { ok: true; siteId: string; property: string | null }
  | { ok: false; siteId: string | null; reason: "cancelled" | "invalid_state" | "scope" | "failed" | "unavailable" };

export type Outcome<T> = { ok: true; value: T } | { ok: false; reason: "not_connected" | "unavailable" | "broken" | "failed"; error: string };

/** What Google said when a token stopped working, in words for the settings page. */
const REVOKED = "Google no longer accepts LogBeam's access. It was removed in the Google account, or its password changed.";

export function createSearchConsole(deps: SearchConsoleDeps) {
  const { store, google, box, stateKey, redirectUri } = deps;
  const now = deps.now ?? (() => new Date());
  const availability: Availability = !google ? "no_google_app" : !box || !stateKey ? "no_secrets_key" : "ready";
  /** Access tokens by site, valid about an hour: one refresh per site per hour, not one per report. */
  const cache = new Map<string, { sealed: string; token: string; expiresAt: number }>();
  const answers = deps.cache ?? createResultCache();

  async function accessToken(c: SearchConsoleConnection, fresh = false): Promise<string> {
    const hit = cache.get(c.siteId);
    if (!fresh && hit && hit.sealed === c.refreshSealed && hit.expiresAt - 60_000 > now().getTime()) return hit.token;
    const refresh = box!.open(c.refreshSealed);
    if (!refresh) throw new GoogleApiError("The stored Google token cannot be opened with this server's LOGBEAM_SECRETS_KEY.", "revoked", 0);
    const t = await google!.refresh(refresh);
    cache.set(c.siteId, { sealed: c.refreshSealed, token: t.accessToken, expiresAt: t.expiresAt.getTime() });
    return t.accessToken;
  }

  /** Runs a Google call with the site's token; a token Google turned down is refreshed once, then the site is marked broken. */
  async function withToken<T>(c: SearchConsoleConnection, run: (token: string) => Promise<T>): Promise<T> {
    try {
      try {
        return await run(await accessToken(c));
      } catch (e) {
        if (!(e instanceof GoogleApiError && e.kind === "revoked" && e.status === 401)) throw e;
        return await run(await accessToken(c, true));
      }
    } catch (e) {
      if (e instanceof GoogleApiError && e.kind === "revoked") {
        cache.delete(c.siteId);
        await store.markBroken(c.siteId, e.status === 0 ? e.message : REVOKED, now());
      }
      throw e;
    }
  }

  async function connected(siteId: string): Promise<Outcome<SearchConsoleConnection>> {
    if (availability !== "ready") return { ok: false, reason: "unavailable", error: "Search Console is not set up on this server." };
    const c = await store.get(siteId);
    if (!c) return { ok: false, reason: "not_connected", error: "This site is not connected to Search Console." };
    if (c.brokenAt) return { ok: false, reason: "broken", error: c.brokenReason ?? REVOKED };
    return { ok: true, value: c };
  }

  const failed = (e: unknown): Outcome<never> =>
    e instanceof GoogleApiError && e.kind === "revoked"
      ? { ok: false, reason: "broken", error: REVOKED }
      : { ok: false, reason: "failed", error: e instanceof Error ? e.message : "Google did not answer." };

  return {
    availability,

    get: (siteId: string) => store.get(siteId),

    /** Google's sign-in address for "Connect Google", and the nonce to keep in the browser's cookie. */
    start(intent: OAuthIntent): { url: string; nonce: string } | null {
      if (availability !== "ready") return null;
      const { state, nonce } = createOAuthState(stateKey!, intent, now());
      return { url: google!.authorizeUrl({ state, redirectUri }), nonce };
    },

    /**
     * Google's answer: checks the state, trades the code for tokens, and saves the connection with the site's
     * property when one clearly matches its domain. `canEdit` re-checks that the person may still change the site.
     */
    async finish(input: {
      state: string | null;
      nonce: string | undefined;
      code: string | null;
      error: string | null;
      userId: string | null;
      canEdit: (siteId: string) => Promise<{ domain: string } | null>;
    }): Promise<FinishResult> {
      if (availability !== "ready") return { ok: false, siteId: null, reason: "unavailable" };
      const intent = readOAuthState(stateKey!, input.state, input.nonce, now());
      if (!intent || intent.userId !== input.userId) return { ok: false, siteId: null, reason: "invalid_state" };
      const site = await input.canEdit(intent.siteId);
      if (!site) return { ok: false, siteId: null, reason: "invalid_state" };
      if (input.error || !input.code) return { ok: false, siteId: intent.siteId, reason: input.error === "access_denied" ? "cancelled" : "failed" };
      try {
        const granted = await google!.exchangeCode(input.code, redirectUri);
        if (!granted.searchConsoleGranted) {
          await google!.revoke(granted.refreshToken);
          return { ok: false, siteId: intent.siteId, reason: "scope" };
        }
        const properties = await google!.listProperties(granted.accessToken);
        const property = pickProperty(site.domain, properties);
        const saved = await store.save(intent.siteId, { googleEmail: granted.email, refreshSealed: box!.seal(granted.refreshToken), property, connectedBy: intent.userId });
        cache.set(intent.siteId, { sealed: saved.refreshSealed, token: granted.accessToken, expiresAt: granted.expiresAt.getTime() });
        return { ok: true, siteId: intent.siteId, property };
      } catch (e) {
        console.error("Search Console connect failed", e instanceof Error ? e.message : e);
        return { ok: false, siteId: intent.siteId, reason: "failed" };
      }
    },

    /** The properties the connected account can read, for the picker. */
    async properties(siteId: string): Promise<Outcome<SearchConsoleProperty[]>> {
      const c = await connected(siteId);
      if (!c.ok) return c;
      try {
        return { ok: true, value: (await withToken(c.value, (t) => google!.listProperties(t))).filter(readable) };
      } catch (e) {
        return failed(e);
      }
    },

    /** Uses `property` for the site, if the connected account can read it. */
    async choose(siteId: string, property: string): Promise<Outcome<string>> {
      const list = await this.properties(siteId);
      if (!list.ok) return list;
      if (!list.value.some((p) => p.url === property)) return { ok: false, reason: "failed", error: "This Google account cannot read that property." };
      await store.setProperty(siteId, property);
      return { ok: true, value: property };
    },

    /** Removes the connection, and asks Google to forget LogBeam's access. */
    async disconnect(siteId: string): Promise<boolean> {
      const c = await store.get(siteId);
      if (!c) return false;
      cache.delete(siteId);
      const refresh = box?.open(c.refreshSealed);
      if (refresh && google) await google.revoke(refresh);
      return store.remove(siteId);
    },

    /** Reads the site's property, or says why it cannot. */
    async analytics(siteId: string): Promise<Outcome<{ connection: SearchConsoleConnection; source: SearchAnalytics }>> {
      const c = await connected(siteId);
      if (!c.ok) return c;
      const conn = c.value;
      if (!conn.property) return { ok: false, reason: "not_connected", error: "Pick the site's Search Console property first." };
      const property = conn.property;
      const live: SearchAnalytics = { query: (q) => withToken(conn, (t) => google!.query(t, property, q)) };
      // Keyed by the token too, so a reconnect (perhaps another account) never sees the old account's answers.
      return { ok: true, value: { connection: conn, source: cached(live, `${siteId}|${property}|${conn.refreshSealed.slice(-16)}`, answers, () => now().getTime()) } };
    },
  };
}

export type SearchConsoleService = ReturnType<typeof createSearchConsole>;
