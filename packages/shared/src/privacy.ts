/** Strip fragment and sensitive-by-default query params, keep UTM and ref params. */
const KEEP_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "source"]);

export function sanitizeUrl(raw: string): { path: string; host: string; utm: Record<string, string>; ref?: string } {
  const u = new URL(raw);
  const utm: Record<string, string> = {};
  let ref: string | undefined;
  for (const [k, v] of u.searchParams) {
    if (!KEEP_PARAMS.has(k)) continue;
    if (k.startsWith("utm_")) utm[k] = v.slice(0, 200);
    else ref = v.slice(0, 200);
  }
  return { path: u.pathname, host: u.hostname, utm, ref };
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const dayFormats = new Map<string, Intl.DateTimeFormat>();

/** "YYYY-MM-DD" of `now` in `timeZone`; UTC for an unknown zone, so a bad setting never drops events. */
export function dayIn(now: Date, timeZone = "UTC"): string {
  if (timeZone === "UTC") return now.toISOString().slice(0, 10);
  let f = dayFormats.get(timeZone);
  if (!f) {
    try {
      // en-CA formats dates as YYYY-MM-DD.
      f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    } catch {
      return now.toISOString().slice(0, 10);
    }
    dayFormats.set(timeZone, f);
  }
  return f.format(now);
}

/**
 * Cookieless visitor id. HMAC over (day, site, ip, user agent) keyed by a server secret.
 * The day is part of the input so ids rotate daily and cannot be linked across days. It is the
 * site's own calendar day, so one visit before and after UTC midnight is still one visitor on the
 * dashboard, which counts days in the site's time zone. The IP is only an input to the hash and is never stored.
 */
export async function privateVisitorId(
  secret: string,
  siteId: string,
  ip: string,
  userAgent: string,
  now: Date,
  timeZone = "UTC",
): Promise<string> {
  const day = dayIn(now, timeZone);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${day}|${siteId}|${ip}|${userAgent}`));
  return toHex(sig).slice(0, 32);
}

/**
 * Crawlers and bots, headless and automated browsers (Selenium, Puppeteer, Playwright, PhantomJS), link
 * previews, uptime and speed checkers, and HTTP libraries. Real browsers never send these words.
 */
const BOT_RE =
  /bot|crawl|spider|slurp|headless|lighthouse|curl\/|wget|python-requests|python-urllib|httpclient|httpx|aiohttp|scrapy|go-http-client|node-fetch|axios\/|okhttp|java\/|libwww-perl|phantomjs|selenium|puppeteer|playwright|facebookexternalhit|bingpreview|google-inspectiontool|gtmetrix|pingdom|uptimerobot|statuscake|checkly|postmanruntime|insomnia/i;

export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return BOT_RE.test(userAgent);
}
