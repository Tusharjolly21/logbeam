import { describe, expect, it } from "vitest";
import { DATACENTER_ASNS } from "./datacenter-asns";
import { SPAM_DOMAINS } from "./referrer-spam";
import { isDatacenterAsn, isSpamReferrer, RELAY_ASNS, requestAsn, requestFilter } from "./shield";

const BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
/** A Worker request: Cloudflare attaches `cf` with the network number. */
const withAsn = (asn: unknown) => Object.assign(new Request("https://collect.logbeam.io/v1/events"), { cf: { asn } });

describe("lists", () => {
  it("are loaded and look like their sources", () => {
    expect(DATACENTER_ASNS.length).toBeGreaterThan(500);
    expect(DATACENTER_ASNS).toContain(16509); // AWS
    expect(SPAM_DOMAINS.length).toBeGreaterThan(1000);
    expect(SPAM_DOMAINS.every((d) => d === d.toLowerCase() && d.includes("."))).toBe(true);
  });
});

describe("requestFilter", () => {
  it("drops bots by user agent", () => {
    expect(requestFilter(new Request("https://x"), "Mozilla/5.0 HeadlessChrome/131.0")).toBe("bot_user_agent");
    expect(requestFilter(new Request("https://x"), "")).toBe("bot_user_agent");
  });
  it("drops data-center networks and keeps homes, phones and privacy relays", () => {
    expect(requestFilter(withAsn(16509), BROWSER)).toBe("datacenter"); // AWS
    expect(requestFilter(withAsn(14061), BROWSER)).toBe("datacenter"); // DigitalOcean
    expect(requestFilter(withAsn(7922), BROWSER)).toBeNull(); // Comcast
    expect(requestFilter(withAsn(55836), BROWSER)).toBeNull(); // Reliance Jio
    for (const relay of RELAY_ASNS) expect(requestFilter(withAsn(relay), BROWSER)).toBeNull();
  });
  it("keeps requests without a network number (the Node collector, local runs)", () => {
    expect(requestFilter(new Request("https://x"), BROWSER)).toBeNull();
    expect(requestAsn(withAsn("16509"))).toBeNull();
    expect(isDatacenterAsn(null)).toBe(false);
  });
});

describe("isSpamReferrer", () => {
  const spam = SPAM_DOMAINS[0]!;
  it("matches a listed domain and its subdomains, in any case", () => {
    expect(isSpamReferrer(spam)).toBe(true);
    expect(isSpamReferrer(`www.${spam}`)).toBe(true);
    expect(isSpamReferrer(`a.b.${spam.toUpperCase()}.`)).toBe(true);
  });
  it("keeps real referrers and direct visits", () => {
    for (const host of ["", "google.com", "www.google.com", "news.ycombinator.com", "chatgpt.com", "t.co", "reddit.com", "github.com", "com"]) expect(isSpamReferrer(host), host).toBe(false);
  });
});
