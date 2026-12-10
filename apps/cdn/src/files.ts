/**
 * What cdn.logbeam.io serves: the tracking script and its optional add-ons, built by packages/script, plus
 * the `_headers` file Cloudflare applies to them. Kept free of file system code so it can be tested alone.
 */

/** The files copied from packages/script/dist. Install snippets point at these names (see @logbeam/sites). */
export const SCRIPT_FILES = ["script.js", "vitals.js", "scroll.js", "problems.js"] as const;

/**
 * Response headers for every script (Cloudflare Workers static assets `_headers` syntax).
 * - The names carry no version, so browsers keep a copy for an hour and Cloudflare serves a stale copy for a
 *   day while it fetches the new one: a release reaches every site within the hour, without a slow first load.
 * - Any site may load them, and fetch them through its own proxy (docs/install/self-hosting-the-script.md).
 * - nosniff: browsers only run them as JavaScript.
 */
export const HEADERS_FILE = `/*.js
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Access-Control-Allow-Origin: *
  X-Content-Type-Options: nosniff
`;

/** Checks a built script before it goes out: present, not empty, and not an HTML error page by mistake. */
export function checkScript(name: string, body: string | null): string | null {
  if (body === null) return `${name} is missing: run \`pnpm --filter @logbeam/script build\` first`;
  if (body.trim().length === 0) return `${name} is empty`;
  if (body.trimStart().startsWith("<")) return `${name} looks like HTML, not JavaScript`;
  return null;
}
