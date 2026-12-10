import { CHECKOUT_DOMAINS, CHECKOUT_HOSTS, isCheckoutHost } from "@logbeam/shared";

/**
 * The source a page view is reported under: its stored referrer host, or "" (direct) when the
 * visitor did not arrive from somewhere else. Two kinds of referrer are not arrivals:
 * - the site itself (a link from one of its own pages);
 * - a payment checkout the site sent the visitor to (checkout.stripe.com, checkout.dodopayments.com...).
 *   The browser names the checkout when it sends the buyer back, but the buyer came from wherever
 *   they found the site, so the checkout must not take that credit (see @logbeam/shared checkout-hosts).
 * The stored referrer keeps the checkout host, so a visit can still say it came back from one.
 */
export function sourceOf(referrer: string, host: string): string {
  if (referrer === host || isCheckoutHost(referrer)) return "";
  return referrer;
}

/** Whether a page view was the buyer coming back from a payment checkout. */
export const returnedFromCheckout = (referrer: string): boolean => isCheckoutHost(referrer);

/** Hosts are inlined in SQL, so only plain host characters may reach it. */
const HOST = /^[a-z0-9.-]+$/;
function sqlList(hosts: readonly string[]): string {
  for (const h of hosts) if (!HOST.test(h)) throw new Error(`not a plain host: ${h}`);
  return `[${hosts.map((h) => `'${h}'`).join(", ")}]`;
}

/**
 * SQL for sourceOf over the events table's referrer and host columns. Built once from constants
 * (checked above), never from input. Old rows stored before "www." was removed still match.
 */
export const SOURCE_SQL = (() => {
  const bare = "replaceRegexpOne(lowerUTF8(referrer), '^www\\\\.', '')";
  const checkout =
    `has(${sqlList(CHECKOUT_HOSTS)}, ${bare})` +
    ` OR arrayExists(d -> ${bare} = d OR endsWith(${bare}, concat('.', d)), ${sqlList(CHECKOUT_DOMAINS)})`;
  return `if(referrer = host OR ${checkout}, '', referrer)`;
})();
