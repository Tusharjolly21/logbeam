import { canonicalReferrerHost } from "@logbeam/shared";
import { brandForHost, brandIcon, type BrandId } from "../icons/brands";
import { siteDomain } from "../icons/resolve";

/** Where a logo's title names the company rather than what people visit from. */
const SOURCE_NAMES: Partial<Record<BrandId, string>> = { hackernews: "Hacker News", chatgpt: "ChatGPT", x: "X", producthunt: "Product Hunt", bing: "Bing" };

/**
 * A source the way people say it: "Google" for www.google.com, "Hacker News" for news.ycombinator.com, any other host
 * as its plain domain ("indiehackers.com"). Use it in sentences and images; tables keep the host. "" (no referrer) is
 * the caller's to word, since "direct visits" or "Direct / none" depends on the sentence.
 */
export function spokenSourceName(host: string): string {
  const domain = siteDomain(canonicalReferrerHost(siteDomain(host) ?? host));
  if (!domain) return host;
  const id = brandForHost(domain);
  return id ? (SOURCE_NAMES[id] ?? brandIcon(id).title) : domain;
}
