/**
 * Whether an origin is a developer's own machine or private network rather than a real public site: localhost, a
 * loopback or private IP address, or a reserved local-only name. The collector never counts visits from one unless the
 * owner adds it to Allowed origins, and never warns about it either: running the site locally is not a problem to fix.
 */
export function isDevOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  let host: string;
  try {
    const u = new URL(origin);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    host = u.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return false;
  }
  if (host.startsWith("[") && host.endsWith("]")) return isPrivateIPv6(host.slice(1, -1));
  const v4 = parseIPv4(host);
  if (v4) return isPrivateIPv4(v4);
  return host === "localhost" || LOCAL_SUFFIXES.some((s) => host.endsWith(s));
}

/** Names that never resolve on the public internet (RFC 6761, RFC 6762, RFC 8375) plus the common home-router one. */
const LOCAL_SUFFIXES = [".localhost", ".local", ".test", ".internal", ".lan", ".home.arpa"];

type IPv4 = [number, number, number, number];

function parseIPv4(host: string): IPv4 | null {
  const parts = host.split(".");
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return null;
  const n = parts.map(Number);
  return n.every((x) => x <= 255) ? (n as IPv4) : null;
}

function isPrivateIPv4([a, b]: IPv4): boolean {
  return (
    a === 0 || // 0.0.0.0, "this host"
    a === 10 ||
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // shared address space (CGNAT, Tailscale)
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isPrivateIPv6(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "::1" || h === "::") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) {
    const v4 = parseIPv4(mapped[1]!);
    return !!v4 && isPrivateIPv4(v4);
  }
  // URL keeps an IPv4-mapped address in hex form: ::ffff:7f00:1 is 127.0.0.1.
  const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1]!, 16);
    const lo = parseInt(hexMapped[2]!, 16);
    return isPrivateIPv4([hi >> 8, hi & 255, lo >> 8, lo & 255]);
  }
  return /^f[cd][0-9a-f]{0,2}:/.test(h) || /^fe[89ab][0-9a-f]?:/.test(h); // unique local fc00::/7, link-local fe80::/10
}
