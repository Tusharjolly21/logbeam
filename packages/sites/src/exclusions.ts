/**
 * Per-site exclusion rules ("shields"): traffic a site owner does not want counted, such as their own
 * visits, a staging hostname, an admin area or a country. The collector checks them before anything is
 * stored, so excluded visits never reach the database. Like Plausible's shields, they apply from the
 * moment they are saved; past data is not changed.
 *
 * - `ip`: one address or a range in CIDR form (IPv4 or IPv6), e.g. "203.0.113.7" or "2001:db8::/48".
 *   The address is compared in memory and never stored.
 * - `path`: a page path pattern, "*" for one path segment and "**" for any number, e.g. "/admin/**".
 * - `country`: a two-letter country code, e.g. "IN".
 * - `hostname`: an exact hostname, or "*.example.com" for every subdomain (not example.com itself).
 */
export const EXCLUSION_KINDS = ["ip", "path", "country", "hostname"] as const;
export type ExclusionKind = (typeof EXCLUSION_KINDS)[number];

export interface Exclusion {
  kind: ExclusionKind;
  /** Normalized: CIDR for ip, upper case for country, lower case for hostname. */
  value: string;
}

export interface SiteExclusion extends Exclusion {
  id: string;
  siteId: string;
  createdAt: Date;
  /**
   * Made by LogBeam rather than a person: the network a team member was on while using the dashboard, so their own
   * visits stay out without anyone adding a rule each day (see AUTO_RULE_TTL_MS). Lapses once nobody uses it.
   */
  auto: boolean;
  /** When a team member was last seen on an automatic rule's network; null for rules a person added. */
  seenAt: Date | null;
}

/**
 * How long an automatic own-visit rule keeps working after a team member last used LogBeam from it. Home and mobile
 * providers hand a released IPv6 /64 or IPv4 address to another customer, so a rule must not outlive its use: the
 * dashboard renews it every few minutes while open. IPv4 lapses sooner, since a mobile carrier can put many people
 * behind one address.
 */
export const AUTO_RULE_TTL_MS = { v6: 3 * 24 * 3600_000, v4: 24 * 3600_000 } as const;

/** The lifetime of an automatic rule with this value: an IPv6 network or an IPv4 address. */
export const autoRuleTtlMs = (value: string): number => (value.includes(":") ? AUTO_RULE_TTL_MS.v6 : AUTO_RULE_TTL_MS.v4);

/** Whether a rule still applies at `now`: every rule a person added does; an automatic one until it lapses. */
export function ruleIsLive(rule: Pick<SiteExclusion, "auto" | "seenAt" | "value">, now: Date): boolean {
  if (!rule.auto) return true;
  return !!rule.seenAt && now.getTime() - rule.seenAt.getTime() < autoRuleTtlMs(rule.value);
}

/** Keeps the per-request check cheap and the cached site small. */
export const MAX_EXCLUSIONS_PER_SITE = 100;
const MAX_PATTERN = 512;

export type AddExclusionResult = { ok: true; exclusion: SiteExclusion } | { ok: false; error: "duplicate" | "limit" };

/** Persistence port. Postgres in production (db/postgres/029_site_exclusions.sql, 040_auto_own_visits.sql), memory in tests and demo mode. */
export interface ExclusionStore {
  /** Oldest first. Automatic rules that lapsed are left out. */
  list(siteId: string): Promise<SiteExclusion[]>;
  /** A person's rule. Adding the value of an automatic rule keeps that rule for good. */
  add(siteId: string, exclusion: Exclusion): Promise<AddExclusionResult>;
  /** Only removes a rule of this site. Returns whether one was removed. */
  remove(siteId: string, id: string): Promise<boolean>;
  /** Which of these sites leave out their team's own visits automatically. */
  autoSites(siteIds: readonly string[]): Promise<Set<string>>;
  /** Switches automatic own-visit rules on or off for a site. Off also removes the automatic rules it made. */
  setAuto(siteId: string, on: boolean): Promise<void>;
  /**
   * Where a team member is now (an IPv6 /64 or an IPv4 address), as an automatic rule on each of these sites that has
   * them switched on: added, or renewed when already there. Lapsed automatic rules of those sites are removed. A rule a
   * person added is never touched. Returns the sites it now covers.
   */
  noteAuto(siteIds: readonly string[], rule: Exclusion): Promise<string[]>;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export function isExclusionKind(v: unknown): v is ExclusionKind {
  return typeof v === "string" && (EXCLUSION_KINDS as readonly string[]).includes(v);
}

/** Checks and normalizes a rule as typed by a person or sent to the API. */
export function parseExclusion(kind: unknown, raw: unknown): Parsed<Exclusion> {
  if (!isExclusionKind(kind)) return { ok: false, error: `kind must be one of ${EXCLUSION_KINDS.join(", ")}` };
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: false, error: "value is required" };
  switch (kind) {
    case "ip": {
      const cidr = parseCidr(value);
      return cidr ? { ok: true, value: { kind, value: formatCidr(cidr) } } : { ok: false, error: "not an IP address or CIDR range (e.g. 203.0.113.7 or 2001:db8::/48)" };
    }
    case "path":
      if (!value.startsWith("/") || value.length > MAX_PATTERN || /\s/.test(value)) return { ok: false, error: "a path starts with / and has no spaces (use * and ** as wildcards)" };
      if (/\*{3,}/.test(value)) return { ok: false, error: "use * for one path segment or ** for any number" };
      return { ok: true, value: { kind, value } };
    case "country":
      return /^[A-Za-z]{2}$/.test(value) ? { ok: true, value: { kind, value: value.toUpperCase() } } : { ok: false, error: "a two-letter country code, e.g. IN or US" };
    case "hostname": {
      const host = value.toLowerCase().replace(/\.$/, "");
      const bare = host.startsWith("*.") ? host.slice(2) : host;
      const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
      return new RegExp(`^${label}(?:\\.${label})+$`).test(bare) || bare === "localhost" ? { ok: true, value: { kind, value: host } } : { ok: false, error: "a hostname like staging.example.com, or *.example.com for every subdomain" };
    }
  }
}

/** What one request or event is checked against. All fields as the collector sees them. */
export interface ExclusionSubject {
  /** The sender's address, compared in memory only. "" when unknown. */
  ip: string;
  /** Two-letter code, "" when unknown. */
  country: string;
  /** Page path and hostname of the event. */
  path: string;
  host: string;
}

/** Rules compiled once per cached site, so each request costs a few comparisons. */
export interface ExclusionMatcher {
  /** No rules at all: skip every check. */
  readonly empty: boolean;
  /** Rules about the sender (ip, country): checked once per request. */
  excludesSender(s: Pick<ExclusionSubject, "ip" | "country">): boolean;
  /** Rules about the page (path, hostname): checked per event. */
  excludesPage(s: Pick<ExclusionSubject, "path" | "host">): boolean;
}

export const NO_EXCLUSIONS: ExclusionMatcher = { empty: true, excludesSender: () => false, excludesPage: () => false };

export function compileExclusions(rules: readonly Exclusion[]): ExclusionMatcher {
  if (rules.length === 0) return NO_EXCLUSIONS;
  const ranges: Cidr[] = [];
  const countries = new Set<string>();
  const paths: { test(path: string): boolean }[] = [];
  const hosts = new Set<string>();
  const suffixes: string[] = [];
  for (const r of rules) {
    if (r.kind === "ip") {
      const c = parseCidr(r.value);
      if (c) ranges.push(c);
    } else if (r.kind === "country") countries.add(r.value.toUpperCase());
    else if (r.kind === "path") paths.push(pathPattern(r.value));
    else if (r.value.startsWith("*.")) suffixes.push(r.value.slice(1).toLowerCase());
    else hosts.add(r.value.toLowerCase());
  }
  return {
    empty: false,
    excludesSender({ ip, country }) {
      if (country && countries.has(country.toUpperCase())) return true;
      if (ranges.length === 0 || !ip) return false;
      const addr = parseIp(ip);
      return !!addr && ranges.some((c) => inRange(addr, c));
    },
    excludesPage({ path, host }) {
      const h = host.toLowerCase();
      if (h && (hosts.has(h) || suffixes.some((s) => h.endsWith(s)))) return true;
      return paths.some((re) => re.test(path));
    },
  };
}

/** Paths longer than this are matched on their first part, the same length the collector stores. */
export const MAX_MATCHED_PATH = 2048;

type GlobToken = { k: "lit"; c: string } | { k: "star" } | { k: "dstar" } | { k: "slashAny"; after: number };

/**
 * "/blog/*" matches one segment, "/docs/**" any depth (also "/docs" itself), everything else literally.
 *
 * Matched by stepping through the path once while tracking every place in the pattern it could have
 * reached (a Thompson automaton), so the work is at most path length times pattern length. A regular
 * expression built from the pattern backtracks: a few "*" against a long crafted path took seconds,
 * on every event the collector checks.
 */
function pathPattern(pattern: string): { test(path: string): boolean } {
  const tokens: GlobToken[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === "*" && pattern[i + 1] === "*") {
      i++;
      const last = tokens.at(-1);
      // "/x/**" also matches "/x": the slash before ** is optional, together with what follows it.
      if (last?.k === "lit" && last.c === "/") tokens[tokens.length - 1] = { k: "slashAny", after: tokens.length + 1 };
      tokens.push({ k: "dstar" });
    } else if (ch === "*") {
      if (tokens.at(-1)?.k !== "star") tokens.push({ k: "star" }); // "**" is handled above; runs of "*" add nothing
    } else tokens.push({ k: "lit", c: ch });
  }
  const end = tokens.length;
  return {
    test(path: string): boolean {
      const input = path.length > MAX_MATCHED_PATH ? path.slice(0, MAX_MATCHED_PATH) : path;
      let on = new Uint8Array(end + 1);
      let next = new Uint8Array(end + 1);
      const reach = (set: Uint8Array, i: number): void => {
        if (set[i]) return;
        set[i] = 1;
        const t = tokens[i];
        if (!t) return;
        if (t.k === "star" || t.k === "dstar") reach(set, i + 1);
        else if (t.k === "slashAny") reach(set, t.after);
      };
      reach(on, 0);
      for (let p = 0; p < input.length; p++) {
        const ch = input[p]!;
        next.fill(0);
        let any = false;
        for (let i = 0; i < end; i++) {
          if (!on[i]) continue;
          const t = tokens[i]!;
          if (t.k === "lit" ? t.c === ch : t.k === "slashAny" ? ch === "/" : false) reach(next, i + 1);
          else if (t.k === "star" ? ch !== "/" : t.k === "dstar") reach(next, i);
          else continue;
          any = true;
        }
        if (!any) return false;
        [on, next] = [next, on];
      }
      return on[end] === 1;
    },
  };
}

/**
 * Phones and laptops on IPv6 pick a new random address in their network every day or so (privacy addresses), keeping
 * only the first half, the /64 network, which a home or office router hands out. So one IPv6 address stops matching
 * the next day; its /64 keeps matching every device on that network. Returns that network as a rule value
 * ("2401:db8:1:2::/64"), or null for an IPv4 address or anything that is not an address.
 */
export function ipv6Network(ip: string): string | null {
  const addr = parseIp(ip);
  if (!addr || addr.v !== 6) return null;
  return formatCidr({ v: 6, n: addr.n & mask(6, IPV6_NETWORK_BITS), bits: IPV6_NETWORK_BITS });
}

/** The length of the network part of an IPv6 address that stays the same while its device changes address. */
export const IPV6_NETWORK_BITS = 64;

/** Whether an ip rule leaves out this address. Any other kind of rule, or a malformed one, never does. */
export function ruleCoversIp(rule: Exclusion, ip: string): boolean {
  if (rule.kind !== "ip") return false;
  const range = parseCidr(rule.value);
  const addr = parseIp(ip);
  return !!range && !!addr && inRange(addr, range);
}

/**
 * How many bits of the address an ip rule fixes: 32 or 128 for one address, fewer for a range. Null for other kinds.
 * An IPv6 rule fixing more than 64 bits only matches one device's address of the day.
 */
export function ruleIpBits(rule: Exclusion): { v: 4 | 6; bits: number } | null {
  const range = rule.kind === "ip" ? parseCidr(rule.value) : null;
  return range && { v: range.v, bits: range.bits };
}

/** Whether every address the ip rule `inner` matches is also matched by the ip rule `outer` (and they differ). */
export function ruleWithin(inner: Exclusion, outer: Exclusion): boolean {
  if (inner.kind !== "ip" || outer.kind !== "ip") return false;
  const a = parseCidr(inner.value);
  const b = parseCidr(outer.value);
  return !!a && !!b && a.v === b.v && a.bits > b.bits && inRange(a, b);
}

// ---- IP addresses -----------------------------------------------------------------------------

interface Addr {
  v: 4 | 6;
  n: bigint;
}
interface Cidr extends Addr {
  bits: number;
}

function parseIpv4(s: string): bigint | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  let n = 0n;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255 || (p.length > 1 && p.startsWith("0"))) return null;
    n = (n << 8n) | BigInt(Number(p));
  }
  return n;
}

function parseIpv6(s: string): bigint | null {
  let text = s.toLowerCase();
  const zone = text.indexOf("%");
  if (zone >= 0) text = text.slice(0, zone);
  // An embedded IPv4 tail ("::ffff:1.2.3.4") becomes two groups.
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (v4) {
    const n = parseIpv4(v4[1]!);
    if (n === null) return null;
    text = `${text.slice(0, -v4[1]!.length)}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

/** An address as the collector sees it; IPv4-mapped IPv6 ("::ffff:1.2.3.4") counts as IPv4. */
export function parseIp(s: string): Addr | null {
  const t = s.trim();
  if (t.includes(":")) {
    const n = parseIpv6(t.replace(/^\[|\]$/g, ""));
    if (n === null) return null;
    if (n >> 32n === 0xffffn) return { v: 4, n: n & 0xffffffffn };
    return { v: 6, n };
  }
  const n = parseIpv4(t);
  return n === null ? null : { v: 4, n };
}

function parseCidr(s: string): Cidr | null {
  const [addrText, bitsText, extra] = s.split("/");
  if (extra !== undefined || !addrText) return null;
  const addr = parseIp(addrText);
  if (!addr) return null;
  const max = addr.v === 4 ? 32 : 128;
  const bits = bitsText === undefined ? max : /^\d{1,3}$/.test(bitsText) ? Number(bitsText) : NaN;
  // A /0 rule would exclude everyone; nobody means that.
  if (!Number.isInteger(bits) || bits < 1 || bits > max) return null;
  return { v: addr.v, n: addr.n & mask(addr.v, bits), bits };
}

function mask(v: 4 | 6, bits: number): bigint {
  const width = v === 4 ? 32n : 128n;
  return ((1n << BigInt(bits)) - 1n) << (width - BigInt(bits));
}

function inRange(a: Addr, c: Cidr): boolean {
  return a.v === c.v && (a.n & mask(c.v, c.bits)) === c.n;
}

function formatCidr(c: Cidr): string {
  const max = c.v === 4 ? 32 : 128;
  const text =
    c.v === 4
      ? [24n, 16n, 8n, 0n].map((s) => ((c.n >> s) & 255n).toString()).join(".")
      : Array.from({ length: 8 }, (_, i) => ((c.n >> BigInt(112 - i * 16)) & 0xffffn).toString(16))
          .join(":")
          .replace(/(^|:)0(:0)+(:|$)/, "::");
  return c.bits === max ? text : `${text}/${c.bits}`;
}
