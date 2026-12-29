import { PUBLIC_DEMO_PATH, PUBLIC_DEMO_SITE_ID } from "./public-demo-path";

/**
 * Keeps crawlers from running the public demo's reports. Every demo page links to every filter, range and drawer, so
 * a crawler that ignores robots.txt finds endless addresses, and each one costs about a second of computing. In
 * December 2026 scrapers on hundreds of thousands of addresses asked for 230,000 of them a day, which was most of the
 * Cloudflare bill and tripped the spending limit that took LogBeam offline.
 *
 * The gate runs in the Worker before Next.js is even loaded (worker/index.ts):
 * - A report's plain page is open to anyone, sets DEMO_COOKIE, and is served from Cloudflare's cache to a visitor
 *   with no other cookie.
 * - Filtered pages, detail pages and the demo's API need that cookie. A person clicking around always has it. These
 *   scrapers use a new address and no cookies for every request, so they get a redirect or a refusal instead.
 *
 * It is a cost guard, not a security check: the demo holds nothing but sample data.
 */

/** Set by a demo page, needed by its filters. Holds no information about the visitor. */
export const DEMO_COOKIE = "lb_demo";
export const DEMO_COOKIE_HEADER = `${DEMO_COOKIE}=1; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`;

const DEMO_API = `/api/sites/${PUBLIC_DEMO_SITE_ID}/`;

export type DemoGate =
  /** Not a demo page view: straight to the app. */
  | { action: "pass" }
  /** A plain demo page. `cacheable`: the request carries nothing that could change the page. */
  | { action: "page"; cacheable: boolean }
  | { action: "redirect"; location: string }
  | { action: "refuse" };

function cookieNames(header: string | null): string[] {
  return (header ?? "").split(";").flatMap((c) => c.split("=", 1)[0]!.trim() || []);
}

export function demoGate(request: Pick<Request, "method" | "url" | "headers">): DemoGate {
  if (request.method !== "GET" && request.method !== "HEAD") return { action: "pass" };
  const url = new URL(request.url);
  const cookies = cookieNames(request.headers.get("cookie"));
  const known = cookies.includes(DEMO_COOKIE);

  if (url.pathname.startsWith(DEMO_API)) return known ? { action: "pass" } : { action: "refuse" };
  if (url.pathname !== PUBLIC_DEMO_PATH && !url.pathname.startsWith(`${PUBLIC_DEMO_PATH}/`)) return { action: "pass" };

  // "/dashboard/demo" and "/dashboard/demo/journeys" are reports; anything deeper is one visitor, goal or person.
  const detail = url.pathname.slice(PUBLIC_DEMO_PATH.length + 1).includes("/");
  if (url.search || detail) {
    if (known) return { action: "pass" };
    return { action: "redirect", location: detail ? PUBLIC_DEMO_PATH : url.pathname };
  }
  const document = request.method === "GET" && !request.headers.has("rsc");
  return { action: "page", cacheable: document && cookies.every((c) => c === DEMO_COOKIE) };
}
