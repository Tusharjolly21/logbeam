import type { StoredEvent } from "../stats/memory";
import { parseProps } from "../stats/props";

const NAMES = ["Ada", "Mateo", "Priya", "Jonas", "Amara", "Kenji", "Lucia", "Noah", "Sofia", "Arjun", "Elena", "Tomás", "Mira", "Felix", "Yara", "Leo"];
const SURNAMES = ["Okafor", "Lindqvist", "Sharma", "Moreau", "Tanaka", "Silva", "Novak", "Haddad", "Becker", "Ruiz", "Kowalski", "Osei"];
const COMPANIES = ["Northwind", "Brightloop", "Fernhill", "Atlas Labs", "Quillstone", "Harbor & Pine", "Lumen Studio", "Driftwood"];

/** A small stable hash, so one demo person always gets the same name. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** The made-up name, email and company of demo user `userId` (names invented, emails on the reserved .example domain). */
export function demoIdentity(userId: string): { name: string; email: string; company: string } {
  const h = hash(userId);
  const first = NAMES[h % NAMES.length]!;
  const last = SURNAMES[(h >>> 8) % SURNAMES.length]!;
  const company = COMPANIES[(h >>> 16) % COMPANIES.length]!;
  return {
    name: `${first} ${last}`,
    email: `${first.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}@${company.toLowerCase().replace(/[^a-z]/g, "")}.example`,
    company,
  };
}

/**
 * Sample sign-ins for demo mode: every demo signup calls identify("u_<visitor>") with made-up traits (all names and
 * companies are invented, emails use the reserved .example domain), and every third person also signs in on a
 * second device a day or more later, so the People pages show linked devices and cross-device journeys.
 */
export function withDemoIdentities(events: readonly StoredEvent[]): StoredEvent[] {
  const out = [...events];
  const userless = events.filter((e) => !e.user_id && e.type === "pageview");
  let n = 0;
  for (const ev of events) {
    if (ev.type !== "event" || ev.name !== "signup" || ev.user_id) continue;
    const userId = `u_${ev.visitor_id}`;
    const h = hash(userId);
    const signup = parseProps(ev.props);
    const traits = {
      ...demoIdentity(userId),
      plan: typeof signup.plan === "string" ? signup.plan : "free",
    };
    const identify = (visitorId: string, ts: string, id: string): StoredEvent => ({
      ...ev,
      event_id: id,
      ts,
      type: "identify",
      name: "identify",
      visitor_id: visitorId,
      user_id: userId,
      props: JSON.stringify(traits),
    });
    n++;
    out.push(identify(ev.visitor_id, ev.ts, `00000000-0000-4000-a000-${n.toString(16).padStart(12, "0")}`));
    if (h % 3 === 0) {
      const later = userless.find((e) => Date.parse(e.ts) > Date.parse(ev.ts) + 86_400_000 && e.visitor_id !== ev.visitor_id && hash(e.visitor_id) % 7 === h % 7);
      if (later) out.push(identify(later.visitor_id, later.ts, `00000000-0000-4000-b000-${n.toString(16).padStart(12, "0")}`));
    }
  }
  return out;
}
