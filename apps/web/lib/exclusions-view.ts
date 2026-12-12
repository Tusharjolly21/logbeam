import { IPV6_NETWORK_BITS, ipv6Network, ruleCoversIp, ruleIpBits, ruleWithin, type Exclusion } from "@logbeam/sites";

/** The parser's messages are written for the API ("value is required"); the settings form shows them as sentences. */
export function exclusionErrorSentence(error: string): string {
  if (error === "value is required") return "Type a rule first.";
  return `${error.charAt(0).toUpperCase()}${error.slice(1)}.`;
}

/** How the "Your own visits" row describes the address the viewer is on now. */
export interface OwnVisits {
  ip: string;
  /** The /64 network of an IPv6 address, which stays the same while the device changes address; null for IPv4. */
  network: string | null;
  /**
   * - "lasting": a rule leaves out this address and keeps doing so (an IPv4 address or range, or an IPv6 range of a /64
   *   or wider).
   * - "today": only this exact IPv6 address is left out; the device moves to a new one within a day.
   * - "none": nothing leaves it out.
   */
  coverage: "lasting" | "today" | "none";
  /** Single-address rules inside the network, which leaving out the network replaces. */
  replaces: number;
}

/** Works out the "Your own visits" row from the site's rules and the address the viewer is on. */
export function ownVisits(rules: readonly Exclusion[], ip: string): OwnVisits {
  const network = ipv6Network(ip);
  const covering = rules.filter((r) => ruleCoversIp(r, ip));
  const lasting = covering.some((r) => {
    const b = ruleIpBits(r);
    return !!b && (b.v === 4 || b.bits <= IPV6_NETWORK_BITS);
  });
  const coverage = lasting ? "lasting" : covering.length > 0 ? "today" : "none";
  const net: Exclusion | null = network ? { kind: "ip", value: network } : null;
  const replaces = net ? rules.filter((r) => ruleWithin(r, net) && ruleIpBits(r)?.bits === 128).length : 0;
  return { ip, network, coverage, replaces };
}

/** The address to leave out from the "Your own visits" row: the network for IPv6, the address itself for IPv4. */
export function ownVisitsRule(own: OwnVisits): string {
  return own.network ?? own.ip;
}
