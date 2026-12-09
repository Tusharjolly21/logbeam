/**
 * Turns the host of a referrer into the one name LogBeam stores and reports it under, so the
 * same source never shows up as several rows ("www.google.com", "google.co.in", "google.com").
 *
 * The collector applies it before an event is stored, and the dashboard applies it again when
 * it picks a logo, so rows stored before a rule existed still get the right icon. Every rule is
 * data in this file: adding a source is one line, and unknown hosts pass through unchanged.
 */

/**
 * Android apps that open a link send "android-app://<package id>" as the referrer, so its host
 * is the package id ("com.linkedin.android"). Each maps to the web host of the same product.
 */
export const ANDROID_APPS: Readonly<Record<string, string>> = {
  "com.google.android.googlequicksearchbox": "google.com",
  "com.google.android.apps.searchlite": "google.com",
  "com.google.android.gm": "mail.google.com",
  "com.google.android.youtube": "youtube.com",
  "com.google.android.apps.bard": "gemini.google.com",
  "com.microsoft.bing": "bing.com",
  "com.microsoft.copilot": "copilot.microsoft.com",
  "com.microsoft.office.outlook": "outlook.live.com",
  "com.linkedin.android": "linkedin.com",
  "com.linkedin.android.lite": "linkedin.com",
  "com.twitter.android": "x.com",
  "com.facebook.katana": "facebook.com",
  "com.facebook.lite": "facebook.com",
  "com.facebook.orca": "messenger.com",
  "com.instagram.android": "instagram.com",
  "com.instagram.barcelona": "threads.net",
  "com.reddit.frontpage": "reddit.com",
  "org.telegram.messenger": "t.me",
  "org.thunderdog.challegram": "t.me",
  "com.whatsapp": "whatsapp.com",
  "com.whatsapp.w4b": "whatsapp.com",
  "com.slack": "slack.com",
  "com.discord": "discord.com",
  "com.pinterest": "pinterest.com",
  "com.zhiliaoapp.musically": "tiktok.com",
  "com.ss.android.ugc.trill": "tiktok.com",
  "com.snapchat.android": "snapchat.com",
  "xyz.blueskyweb.app": "bsky.app",
  "com.quora.android": "quora.com",
  "com.medium.reader": "medium.com",
  "com.substack.app": "substack.com",
  "com.github.android": "github.com",
  "jp.naver.line.android": "line.me",
  "com.kakao.talk": "kakaotalk.com",
  "com.tencent.mm": "wechat.com",
  "com.sina.weibo": "weibo.com",
  "com.vkontakte.android": "vk.com",
  "com.openai.chatgpt": "chatgpt.com",
  "com.anthropic.claude": "claude.ai",
  "ai.perplexity.app.android": "perplexity.ai",
  "com.deepseek.chat": "deepseek.com",
  "ai.x.grok": "grok.com",
  "com.yandex.searchapp": "yandex.com",
  "com.duckduckgo.mobile.android": "duckduckgo.com",
};

/**
 * Hosts that are one source under another name: short links (t.co is X), mirrors and the
 * country or language subdomains of a search engine. A host matches when it is one of these
 * or a subdomain of one. Hosts whose subdomains are different sites (github.io, substack.com,
 * medium.com, blogspot.com) are deliberately not here.
 */
const SAME_SOURCE: ReadonlyArray<readonly [canonical: string, hosts: readonly string[]]> = [
  ["x.com", ["x.com", "twitter.com", "t.co"]],
  ["facebook.com", ["facebook.com", "fb.com", "fb.me"]],
  ["instagram.com", ["instagram.com"]],
  ["linkedin.com", ["linkedin.com", "lnkd.in"]],
  ["reddit.com", ["reddit.com", "redd.it"]],
  ["youtube.com", ["youtube.com", "youtu.be"]],
  ["pinterest.com", ["pinterest.com", "pin.it"]],
  ["tiktok.com", ["tiktok.com"]],
  ["threads.net", ["threads.net", "threads.com"]],
  ["t.me", ["t.me", "telegram.me", "telegram.org"]],
  ["whatsapp.com", ["whatsapp.com", "wa.me"]],
  ["discord.com", ["discord.com", "discordapp.com", "discord.gg"]],
  ["slack.com", ["slack.com"]],
  ["bing.com", ["bing.com"]],
  ["search.yahoo.com", ["search.yahoo.com"]],
  ["baidu.com", ["baidu.com"]],
  ["duckduckgo.com", ["duckduckgo.com"]],
  ["chatgpt.com", ["chatgpt.com", "chat.openai.com"]],
  ["gemini.google.com", ["gemini.google.com", "bard.google.com"]],
  ["meta.ai", ["meta.ai"]],
  ["perplexity.ai", ["perplexity.ai"]],
  ["claude.ai", ["claude.ai"]],
];

/** Search engines that run one site per country: google.co.in, google.de, yandex.ru... */
const COUNTRY_SITES: ReadonlyArray<readonly [canonical: string, pattern: RegExp]> = [
  ["google.com", /^google\.(?:com?\.[a-z]{2}|[a-z]{2,3})$/],
  ["yandex.com", /^(?:yandex\.(?:com?\.[a-z]{2}|[a-z]{2,3})|ya\.ru)$/],
];

/**
 * Prefixes that only say which edition of a site sent the visitor (mobile, link redirector,
 * AMP), never which site: "m.baidu.com", "l.facebook.com", "lm.facebook.com", "l.meta.ai".
 * Removed only while at least two labels remain, so "m.me" (Messenger) stays as it is.
 */
const EDITION_PREFIX = /^(?:www\d{0,3}|m|mobile|l|lm|amp)\.(?=[^.]+\.[^.]+)/;

const matches = (host: string, base: string) => host === base || host.endsWith(`.${base}`);

/**
 * The name a referrer host is stored and reported under: lower case, without "www." or a
 * mobile/redirect prefix, Android app ids mapped to their site, and known aliases of one
 * source folded together. "" stays "". Unknown hosts come back cleaned but otherwise unchanged.
 */
export function canonicalReferrerHost(raw: string): string {
  let host = raw.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return "";
  const app = ANDROID_APPS[host];
  if (app) return app;
  while (EDITION_PREFIX.test(host)) host = host.replace(EDITION_PREFIX, "");
  for (const [canonical, pattern] of COUNTRY_SITES) if (pattern.test(host)) return canonical;
  for (const [canonical, hosts] of SAME_SOURCE)
    if (hosts.some((h) => matches(host, h))) return canonical;
  return host;
}

/** Whether two hosts are the same site apart from "www.", e.g. a page linking to its own home. */
export function sameSiteHost(a: string, b: string): boolean {
  const bare = (h: string) => h.trim().toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  return bare(a) === bare(b);
}
