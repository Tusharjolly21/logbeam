import { parseExclusion, ruleIpBits, ruleWithin, type ExclusionStore } from "@logbeam/sites";
import { ownVisits, ownVisitsRule } from "./exclusions-view";

export type LeaveOutResult = { ok: true; rule: string; replaced: number } | { ok: false; error: string };

/**
 * "Your own visits" in one click: leaves out where the viewer is now. For IPv6 that is the whole /64 network, since
 * phones and laptops change their address within it every day; the single addresses inside it are then redundant, so
 * they are removed to keep the list short. For IPv4 it is the address itself. Adding what is already there is fine.
 */
export async function leaveOutOwnVisits(store: ExclusionStore, siteId: string, ip: string): Promise<LeaveOutResult> {
  const parsedIp = parseExclusion("ip", ip);
  if (!parsedIp.ok) return { ok: false, error: "LogBeam can't see your address right now. Add it as a rule below instead." };
  const rules = await store.list(siteId);
  const own = ownVisits(rules, ip);
  if (own.coverage === "lasting") return { ok: true, rule: ownVisitsRule(own), replaced: 0 };
  const parsed = parseExclusion("ip", ownVisitsRule(own));
  if (!parsed.ok) return { ok: false, error: "LogBeam can't see your address right now. Add it as a rule below instead." };
  const added = await store.add(siteId, parsed.value);
  if (!added.ok && added.error === "limit") return { ok: false, error: "This site has the most rules it can have. Remove one first." };
  let replaced = 0;
  for (const r of rules) {
    if (r.kind === "ip" && ruleWithin(r, parsed.value) && ruleIpBits(r)?.bits === 128 && (await store.remove(siteId, r.id))) replaced++;
  }
  return { ok: true, rule: parsed.value.value, replaced };
}
