/**
 * Prompts for the features that need a little code after the script is in: who signed in (People), custom events
 * (Goals, Overview), payments (Revenue) and AI crawlers (AI crawlers, AI search). Each one is a single message a coding
 * agent can follow without asking anything: what to add, where, the exact calls, and what to report back. Like the
 * install prompt, they assume the script tag (the npm package is not published) and never contain a secret: server
 * keys are read from an environment variable the owner creates in settings.
 */

/** Lets calls run before the deferred script has loaded; the script replays them. */
export const QUEUE_STUB = "window.logbeam = window.logbeam || function () { (window.logbeam.q = window.logbeam.q || []).push(arguments) };";

const RULES = [
  "Rules:",
  "- Don't ask me questions unless something truly blocks you. Pick the sensible option and tell me what you chose.",
  "- Don't install a package for this.",
  "- Don't change anything else, and don't commit or push unless I ask.",
] as const;

/** Making sure the tag can link visits to people: without data-mode="product" the script keeps no id. */
const productModeStep = (scriptSrc: string) =>
  `Find the LogBeam script tag (src ${scriptSrc}). If it has no data-mode="product" attribute, add it. Keep its other attributes exactly as they are.`;

const stubStep = [
  "These calls can run before the LogBeam script has loaded, so add this line once, before the first call (for example in the root layout, right before the script tag):",
  "",
  `   ${QUEUE_STUB}`,
  "",
  "   In TypeScript, declare window.logbeam as an optional function so it compiles.",
].join("\n");

function numbered(steps: readonly string[]): string[] {
  return steps.map((s, i) => `${i + 1}. ${s}`);
}

/** The call People needs, as the by-hand view shows it too. */
export const IDENTIFY_CALL = 'logbeam("identify", user.id, { name: user.name, email: user.email, plan: user.plan });';
export const RESET_CALL = 'logbeam("reset");';

/** People: link visits to the signed-in user, and forget them on sign-out. */
export function identifyPrompt({ domain, scriptSrc }: { domain: string; scriptSrc: string }): string {
  return [
    `Tell LogBeam who is signed in on this project (the website ${domain}), so its People page shows each user with every visit they made, before and after signing in.`,
    "",
    ...numbered([
      productModeStep(scriptSrc),
      [
        "Right after a user signs in, and on page load whenever a user is already signed in, call:",
        "",
        `   ${IDENTIFY_CALL}`,
        "",
        "   The first argument is the app's own stable user id (not the email). Pass only the details the app has, such as name, email and plan, and never passwords, tokens or payment details.",
      ].join("\n"),
      `When the user signs out, call ${RESET_CALL} so the next person on this device starts fresh.`,
      stubStep,
    ]),
    "",
    ...RULES,
    "",
    "When you're done, tell me which files you changed and which user details you send.",
  ].join("\n");
}

/** The example custom event, as the by-hand views show it. */
export const TRACK_CALL = 'logbeam("track", "signup_completed", { plan: "pro" });';

/** Goals and Overview: track the few actions that matter, so they can become goals. */
export function eventsPrompt({ domain, scriptSrc }: { domain: string; scriptSrc: string }): string {
  return [
    `Track the key actions on this project (the website ${domain}) as LogBeam custom events, so I can count them as goals.`,
    "",
    `The LogBeam script (src ${scriptSrc}) is already on every page. An event is sent like this:`,
    "",
    `   ${TRACK_CALL}`,
    "",
    ...numbered([
      "Find the 3 to 6 actions that matter most on this site, such as signing up, logging in, starting a checkout, buying, upgrading, sending a contact form or clicking the main call to action. Add one track call where each one succeeds (after the form is accepted, not when the page loads).",
      "Name events in snake_case, starting with a letter, under 40 characters: signup_completed, checkout_started. Add a property or two when it helps, such as plan or source. Never send names, emails or other personal details.",
      stubStep,
    ]),
    "",
    ...RULES,
    "",
    "When you're done, list each event you added, where it fires and its properties, so I can add them as goals in LogBeam.",
  ].join("\n");
}

export interface RevenuePromptInput {
  domain: string;
  scriptSrc: string;
  /** The collector's origin, "https://collect.logbeam.io". */
  collector: string;
  /** Revenue settings, absolute: where the owner connects a provider or creates the key. */
  settingsUrl: string;
}

/** Revenue: tie each payment to its visitor, by the payment provider's metadata or the revenue API. */
export function revenuePrompt({ domain, scriptSrc, collector, settingsUrl }: RevenuePromptInput): string {
  return [
    `Send this project's payments to LogBeam (the website ${domain}), so I can see revenue and which visits led to each purchase.`,
    "",
    ...numbered([
      productModeStep(scriptSrc),
      `In the browser, read the visitor's LogBeam id with logbeam("visitorId") and send it to the server with the checkout or buy request. It is a plain string once the script has loaded.`,
      [
        "Find how the site takes payments, then:",
        '- Stripe: put the id in the Checkout Session\'s metadata as logbeam_visitor_id. For subscriptions put it in subscription_data.metadata instead, so every renewal carries it. With a Payment Link, add ?client_reference_id=<the id> to the link.',
        "- Dodo Payments or Polar: put the id in the checkout's metadata as logbeam_visitor_id.",
        `  For these three, LogBeam receives each payment and refund from the provider itself once I connect it in LogBeam, so add nothing else.`,
        `- Anything else: after a payment succeeds on the server, send it to ${collector}/v1/revenue with a POST, the header "Authorization: Bearer " plus the LOGBEAM_REVENUE_KEY environment variable, and a JSON body like {"events":[{"type":"purchase","order_id":"ord_1042","amount_cents":4900,"currency":"USD","anonymous_id":"<the visitor id>"}]}. Add "user_id" too when the buyer is signed in. Send a refund the same way with "type":"refund" and the same order_id. Never put the key in browser code, add LOGBEAM_REVENUE_KEY to the example env file if there is one, and don't let a LogBeam error fail the payment.`,
      ].join("\n"),
      stubStep,
    ]),
    "",
    ...RULES,
    "",
    `When you're done, tell me which files you changed, and what to finish in LogBeam at ${settingsUrl}: connecting the payment provider, or creating the revenue key and setting LOGBEAM_REVENUE_KEY where the site is hosted.`,
  ].join("\n");
}

export interface CrawlersPromptInput {
  domain: string;
  /** The crawler endpoint's origin, "https://crawl.logbeam.io". */
  crawlerUrl: string;
  /** AI crawler settings, absolute: where the owner creates the key. */
  settingsUrl: string;
}

/** AI crawlers and AI search: report bot requests from the server, since crawlers run no JavaScript. */
export function crawlersPrompt({ domain, crawlerUrl, settingsUrl }: CrawlersPromptInput): string {
  return [
    `Report AI crawler visits on this project (the website ${domain}) to LogBeam, so I can see which AI companies read the site. Crawlers such as GPTBot and ClaudeBot don't run JavaScript, so this has to happen on the server.`,
    "",
    ...numbered([
      "In the server or edge code that sees every request (Next.js middleware, an Express or Hono middleware, a Cloudflare Worker and so on), pick out requests whose User-Agent looks like a bot: it contains bot, crawl, spider, GPT, Claude, Perplexity or similar.",
      `For each one, send a POST to ${crawlerUrl}/v1/crawlers with the header "Authorization: Bearer " plus the LOGBEAM_CRAWLER_KEY environment variable and a JSON body like {"requests":[{"url":"https://${domain}/pricing","user_agent":"<the User-Agent>","status":200}]}, using the request's real URL and response status.`,
      "Send it in the background (waitUntil, or a promise you don't await) so it never slows the page, and ignore its errors. Never put the key in browser code, and add LOGBEAM_CRAWLER_KEY to the example env file if there is one.",
      "If the site has no server or middleware at all (a purely static export), stop and tell me instead.",
    ]),
    "",
    ...RULES,
    "",
    `When you're done, tell me which files you changed, and to create the crawler key at ${settingsUrl} and set LOGBEAM_CRAWLER_KEY where the site is hosted.`,
  ].join("\n");
}
