import type { StoredEvent } from "../stats/memory";

/**
 * Events for the people tests, shared by the memory and ClickHouse runs:
 * - u1 browses anonymously on a laptop (a1), signs in there, then signs in on a phone (a2) with new traits.
 *   One laptop page view was retried, so it is stored twice.
 * - a3 signs in as u2, then as u1 (a shared computer): it stays u2's.
 * - u3 exists only through a server event, stored under "user:u3".
 * - Site s2 has a u1 of its own, which must never show on s1.
 */
const at = (min: number) => new Date(Date.UTC(2026, 10, 1, 12, min)).toISOString();
let n = 0;
function ev(over: Partial<StoredEvent> & Pick<StoredEvent, "visitor_id" | "ts">): StoredEvent {
  n++;
  return {
    event_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    site_id: "s1",
    type: "pageview",
    name: "page_view",
    host: "example.com",
    path: "/",
    referrer: "",
    utm: {},
    country: "DE",
    device: "desktop",
    browser: "Firefox",
    os: "Linux",
    user_id: "",
    props: "{}",
    ...over,
  };
}
const identify = (visitor_id: string, ts: string, user_id: string, traits: Record<string, unknown>) =>
  ev({ visitor_id, ts, user_id, type: "identify", name: "identify", props: JSON.stringify(traits) });

const retried = ev({ visitor_id: "a1", ts: at(1), path: "/pricing" });

export const PERSON_EVENTS: StoredEvent[] = [
  ev({ visitor_id: "a1", ts: at(0), referrer: "news.ycombinator.com" }),
  retried,
  { ...retried, ts: new Date(Date.parse(at(1)) + 500).toISOString() },
  identify("a1", at(2), "u1", { plan: "free", seats: 1 }),
  ev({ visitor_id: "a1", ts: at(3), user_id: "u1", type: "event", name: "signup", props: JSON.stringify({ plan: "free" }) }),
  identify("a2", at(4), "u1", { plan: "pro" }),
  ev({ visitor_id: "a2", ts: at(5), user_id: "u1", path: "/app", device: "mobile", browser: "Safari", os: "iOS" }),
  identify("a3", at(6), "u2", { company: "Acme Inc", tags: ["beta"] }),
  identify("a3", at(7), "u1", {}),
  ev({ visitor_id: "user:u3", ts: at(8), user_id: "u3", type: "event", name: "invoice_paid", path: "", host: "" }),
  ev({ visitor_id: "b1", ts: at(9) }),
  identify("z1", at(10), "u1", { plan: "enterprise" }),
].map((e) => (e.visitor_id === "z1" ? { ...e, site_id: "s2" } : e));

export const personAt = at;

const purchase = (visitor_id: string, ts: string, customerId: string) =>
  ev({ site_id: "s3", visitor_id, ts, user_id: customerId, type: "purchase", name: "purchase", props: JSON.stringify({ provider: "dodo", amount_cents: 4900, currency: "USD" }) });

/**
 * Payments from a provider's webhook on site s3. They store the provider's customer id ("cus_…") as user_id,
 * which must never become a person:
 * - p1 is a guest who pays first, then signs in as u5: the browser is u5's.
 * - p2 pays and never signs in: no person.
 * - p3 is signed in as u6 and then pays: still u6, last seen at the sign-in.
 */
export const PAYMENT_EVENTS: StoredEvent[] = [
  ev({ site_id: "s3", visitor_id: "p1", ts: at(20), path: "/pricing" }),
  purchase("p1", at(21), "cus_guest"),
  { ...identify("p1", at(22), "u5", { name: "Guest Buyer", email: "guest@example.com" }), site_id: "s3" },
  ev({ site_id: "s3", visitor_id: "p1", ts: at(23), user_id: "u5", path: "/dashboard" }),
  purchase("p2", at(24), "cus_never_signed_in"),
  { ...identify("p3", at(25), "u6", { name: "Signed In" }), site_id: "s3" },
  purchase("p3", at(26), "cus_signed_in"),
];
