/** Schemes a redirect may never use: they would run code or read local files instead of reaching an app. */
const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:", "ftp:", "ws:", "wss:"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parse(uri: string): URL | null {
  try {
    return new URL(uri);
  } catch {
    return null;
  }
}

const isLoopback = (u: URL) => u.protocol === "http:" && LOOPBACK.has(u.hostname);

/**
 * Whether an app may register this redirect URI (OAuth 2.1 and RFC 8252): https anywhere, http only to
 * this machine (desktop apps and CLIs listen on a loopback port), or an app's own scheme
 * (cursor://, com.example.app:/). No fragments, no user info.
 */
export function isAllowedRedirectUri(uri: string): boolean {
  if (uri.length > 2000) return false;
  const u = parse(uri);
  if (!u || u.hash || u.username || u.password || BLOCKED_SCHEMES.has(u.protocol)) return false;
  if (u.protocol === "https:") return u.hostname !== "";
  if (u.protocol === "http:") return isLoopback(u);
  return /^[a-z][a-z0-9+.-]*:$/.test(u.protocol);
}

/** Loopback redirects match whatever the port (RFC 8252 section 7.3); everything else must match exactly. */
export function redirectMatches(registered: readonly string[], presented: string): boolean {
  if (registered.includes(presented)) return true;
  const p = parse(presented);
  if (!p || !isLoopback(p)) return false;
  const withoutPort = (u: URL) => `${u.protocol}//${u.hostname}${u.pathname}${u.search}`;
  return registered.some((r) => {
    const u = parse(r);
    return u !== null && isLoopback(u) && withoutPort(u) === withoutPort(p);
  });
}

/**
 * Where to show the code goes on the consent page. A website shows as its host. An app's own scheme
 * shows whole, because its "host" is often empty or meaningless ("com.example.app:/cb") and hiding the
 * rest would hide where the code really goes.
 */
export function redirectLabel(uri: string): string {
  const u = parse(uri);
  if (!u) return uri;
  return u.protocol === "https:" || u.protocol === "http:" ? u.host : uri;
}

/**
 * Who receives the code. "web": a website anyone on the internet could run, so the host is what to
 * trust. "device": a loopback port or an app's own scheme, which only reaches an app on the user's own
 * computer; nobody else can receive a code sent there.
 */
export function redirectTarget(uri: string): { kind: "web"; host: string } | { kind: "device" } | null {
  const u = parse(uri);
  if (!u) return null;
  if (u.protocol === "https:") return { kind: "web", host: u.hostname.toLowerCase().replace(/\.$/, "") };
  return isLoopback(u) || (u.protocol !== "http:" && !BLOCKED_SCHEMES.has(u.protocol)) ? { kind: "device" } : null;
}
