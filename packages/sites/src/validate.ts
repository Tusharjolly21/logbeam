import type { CollectionMode } from "./types";

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/**
 * Accepts "example.com", "https://www.example.com/path" or "Example.COM." and returns the bare
 * lowercase hostname without "www.", or null. Dropping www means example.com and www.example.com
 * are one site (both are allowed origins by default). Localhost is allowed; IPs and ports are not.
 */
export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(s)) s = `https://${s}`;
  let host: string;
  try {
    const u = new URL(s);
    if (u.port || u.username || u.password) return null;
    host = u.hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  if (host.startsWith("www.")) host = host.slice(4);
  if (host === "localhost") return host;
  if (host.length > 253 || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return null;
  return host;
}

/** Default allowed origins for a domain: the apex and www over https (http for localhost). */
export function defaultOrigins(domain: string): string[] {
  if (domain === "localhost") return ["http://localhost"];
  const apex = domain.startsWith("www.") ? domain.slice(4) : domain;
  return [`https://${apex}`, `https://www.${apex}`];
}

/** Parses one origin per line or comma. Each must be scheme://host[:port] with no path. */
export function parseOrigins(input: string): { ok: true; value: string[] } | { ok: false; error: string } {
  const parts = input.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { ok: false, error: "Add at least one origin." };
  if (parts.length > 20) return { ok: false, error: "At most 20 origins." };
  const out = new Set<string>();
  for (const p of parts) {
    let u: URL;
    try {
      u = new URL(p);
    } catch {
      return { ok: false, error: `Not a valid origin: ${p}` };
    }
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.origin === "null" || `${u.origin}/` !== u.href.replace(/\/?$/, "/"))
      return { ok: false, error: `Use just scheme and host, like https://example.com (got ${p})` };
    out.add(u.origin);
  }
  return { ok: true, value: [...out] };
}

export function isMode(v: unknown): v is CollectionMode {
  return v === "private" || v === "product";
}

/** True for an IANA time zone name the runtime knows, like "Asia/Kolkata" or "UTC". */
export function isTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
