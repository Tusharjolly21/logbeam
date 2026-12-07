import type { StoredEvent } from "../stats/memory";

let n = 0;
/** A page view for MemoryStats. */
export function pageview(ts: string, visitor: string, path = "/", referrer = "", site = "s1"): StoredEvent {
  return {
    event_id: `e-${++n}`,
    site_id: site,
    ts,
    type: "pageview",
    name: "page_view",
    host: "acme.com",
    path,
    referrer,
    utm: {},
    country: "",
    device: "",
    browser: "",
    os: "",
    visitor_id: visitor,
    props: "{}",
  };
}
