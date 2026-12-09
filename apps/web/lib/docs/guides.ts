import type { MarkId } from "@/lib/icons/brands";
import type { IconName } from "@/lib/marketing/content";

/**
 * The public install guides at /docs, as data: components/docs renders them, the sitemap and llms.txt list
 * them, and tests check every snippet against the tracking script's real attributes. They use the script
 * tag from cdn.logbeam.io, which works today on any site. Text supports the marks in lib/inline-text.ts.
 */

/** The address every snippet loads. */
export const SCRIPT_SRC = "https://cdn.logbeam.io/script.js";
/** Stands in for the project key; the site's settings in LogBeam show the real one. */
export const KEY_PLACEHOLDER = "lb_live_...";

export const SCRIPT_TAG = `<script defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}"></script>`;

/** Queues calls made before the script has loaded; the script replays them. */
export const STUB = `<script>
  window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };
</script>`;

export type DocBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "code"; label: string; code: string }
  | { kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] };

export interface DocSection {
  /** Anchor on the page. */
  id: string;
  icon: IconName;
  title: string;
  blocks: readonly DocBlock[];
}

export interface InstallGuide {
  /** /docs/install/<slug>. */
  slug: string;
  /** "Next.js". */
  name: string;
  mark: MarkId;
  /** The page's meta description. */
  description: string;
  /** One or two sentences under the title. */
  lead: string;
  /** Where the tag goes in this framework: the part that differs between guides. */
  setup: readonly DocSection[];
}

const p = (text: string): DocBlock => ({ kind: "p", text });
const code = (label: string, text: string): DocBlock => ({ kind: "code", label, code: text });

/** Page views on client-side navigation: true of every single-page framework, said once per guide. */
const SPA_NOTE = p(
  "Client-side navigations are recorded as page views automatically: the script follows `history.pushState`, `replaceState` and back and forward. Changes to the `#hash` alone are ignored.",
);

const TS_GLOBAL = `// logbeam.d.ts: lets TypeScript know about the function the script adds
declare global {
  interface Window {
    logbeam?: (command: string, ...args: unknown[]) => unknown;
  }
}
export {};`;

export const GUIDES: readonly InstallGuide[] = [
  {
    slug: "html",
    name: "HTML",
    mark: "html",
    description: "Add LogBeam to any website with one script tag in the page head: no build step, no cookies, under 2 KB.",
    lead: "Works on any site where you can edit the `<head>`: hand-written HTML, static site generators, or a CMS with a custom code field.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag",
        blocks: [
          p("Paste the tag into the `<head>` of every page, usually in a shared layout or template. Copy it from your site's settings in LogBeam, where the key is already filled in."),
          code("In the <head> of every page", SCRIPT_TAG),
          p("`defer` lets the page finish loading first, so the script never slows it down. Page views are counted on load."),
          SPA_NOTE,
        ],
      },
    ],
  },
  {
    slug: "nextjs",
    name: "Next.js",
    mark: "nextjs",
    description: "Add privacy-friendly analytics to a Next.js app, App Router or Pages Router, with next/script. Route changes are counted automatically.",
    lead: "For the App Router and the Pages Router. `next/script` loads the tag after the page is interactive.",
    setup: [
      {
        id: "app-router",
        icon: "code",
        title: "App Router",
        blocks: [
          p("Add the script to the root layout, so it runs on every page:"),
          code(
            "app/layout.tsx",
            `import Script from "next/script";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}" strategy="afterInteractive" />
      </body>
    </html>
  );
}`,
          ),
          p("Navigations with `<Link>` and `router.push` are recorded as page views automatically."),
        ],
      },
      {
        id: "pages-router",
        icon: "layers",
        title: "Pages Router",
        blocks: [
          code(
            "pages/_app.tsx",
            `import Script from "next/script";
import type { AppProps } from "next/app";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <Script src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}" strategy="afterInteractive" />
    </>
  );
}`,
          ),
        ],
      },
      {
        id: "typescript",
        icon: "settings",
        title: "Calling it from TypeScript",
        blocks: [
          p("The script adds `window.logbeam`. Declare it once and call it from client components, after the outcome succeeds:"),
          code("logbeam.d.ts", TS_GLOBAL),
          code("Any client component", `window.logbeam?.("track", "upgrade_completed", { plan: "pro" });`),
          p("Server components and route handlers run on the server, where there is no `window`: track server-side outcomes from the browser once the response comes back."),
        ],
      },
    ],
  },
  {
    slug: "react",
    name: "React",
    mark: "react",
    description: "Add LogBeam analytics to a React app built with Vite, Create React App or React Router. One tag, route changes counted automatically.",
    lead: "For React apps without a server framework: Vite, Create React App, or React Router in single-page mode. Using Next.js? See the [Next.js guide](/docs/install/nextjs).",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to index.html",
        blocks: [
          p("Single-page React apps have one HTML file. Add the tag to its `<head>`:"),
          code("index.html", `<head>\n  <!-- your other tags -->\n  ${SCRIPT_TAG}\n</head>`),
          SPA_NOTE,
        ],
      },
      {
        id: "typescript",
        icon: "settings",
        title: "Calling it from TypeScript",
        blocks: [code("src/logbeam.d.ts", TS_GLOBAL), code("Any component", `window.logbeam?.("track", "signup_completed", { plan: "pro" });`)],
      },
    ],
  },
  {
    slug: "vue",
    name: "Vue",
    mark: "vue",
    description: "Add LogBeam analytics to a Vue 3 app built with Vite, with or without Vue Router. One tag in index.html, route changes counted automatically.",
    lead: "For Vue 3 apps built with Vite, with or without Vue Router. Using Nuxt? See the [Nuxt guide](/docs/install/nuxt).",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to index.html",
        blocks: [code("index.html", `<head>\n  <!-- your other tags -->\n  ${SCRIPT_TAG}\n</head>`), p("Navigations with `<RouterLink>` and `router.push` are recorded as page views automatically.")],
      },
    ],
  },
  {
    slug: "nuxt",
    name: "Nuxt",
    mark: "nuxt",
    description: "Add LogBeam analytics to a Nuxt 3 or Nuxt 4 app through app.head in nuxt.config. Navigations with NuxtLink are counted automatically.",
    lead: "For Nuxt 3 and 4. Nuxt adds the tag to every page it renders.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag in nuxt.config",
        blocks: [
          code(
            "nuxt.config.ts",
            `export default defineNuxtConfig({
  app: {
    head: {
      script: [{ src: "${SCRIPT_SRC}", defer: true, "data-key": "${KEY_PLACEHOLDER}" }],
    },
  },
});`,
          ),
          p("Navigations with `<NuxtLink>` and `navigateTo` are recorded as page views automatically."),
          p("Call `window.logbeam` only in the browser, for example in an event handler or `onMounted`: it does not exist during server rendering."),
        ],
      },
    ],
  },
  {
    slug: "svelte",
    name: "Svelte",
    mark: "svelte",
    description: "Add LogBeam analytics to a Svelte app built with Vite. One tag in index.html, no cookies, under 2 KB.",
    lead: "For Svelte apps built with Vite, without SvelteKit. Using SvelteKit? See the [SvelteKit guide](/docs/install/sveltekit).",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to index.html",
        blocks: [code("index.html", `<head>\n  <!-- your other tags -->\n  ${SCRIPT_TAG}\n</head>`), SPA_NOTE],
      },
    ],
  },
  {
    slug: "sveltekit",
    name: "SvelteKit",
    mark: "svelte",
    description: "Add LogBeam analytics to a SvelteKit app in src/app.html. Client-side navigations with links and goto are counted automatically.",
    lead: "SvelteKit renders every page from one template, `src/app.html`. Add the tag there.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to src/app.html",
        blocks: [
          code(
            "src/app.html",
            `<head>
  <meta charset="utf-8" />
  ${SCRIPT_TAG}
  %sveltekit.head%
</head>`,
          ),
          p("Client-side navigations (links and `goto`) are recorded as page views automatically."),
          p("Call `window.logbeam` only in the browser, for example in an event handler or `onMount`: it does not exist during server rendering."),
        ],
      },
    ],
  },
  {
    slug: "astro",
    name: "Astro",
    mark: "astro",
    description: "Add LogBeam analytics to an Astro site from the base layout. Works with view transitions and the ClientRouter.",
    lead: "The simplest setup for content sites: the tag in the `<head>` of your base layout.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your layout",
        blocks: [
          code(
            "src/layouts/Layout.astro",
            `<html lang="en">
  <head>
    <script is:inline defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}"></script>
  </head>
  <body>
    <slot />
  </body>
</html>`,
          ),
          p("`is:inline` tells Astro to leave the tag as written instead of bundling it."),
          p("With Astro's `<ClientRouter />`, navigations go through the History API and are recorded as page views automatically. The script runs once, so do not mark it `data-astro-rerun`."),
        ],
      },
    ],
  },
];

/** The parts that are the same for every framework: events, options, modes and checking the install. */
export const COMMON_SECTIONS: readonly DocSection[] = [
  {
    id: "custom-events",
    icon: "tag",
    title: "Track custom events",
    blocks: [
      p("Put this stub before the tag. It queues calls made before the script loads, and the script sends them once it starts:"),
      code("Before the script tag", STUB),
      p("Then, anywhere in the browser:"),
      code(
        "Custom events",
        `logbeam("track", "signup_completed", { plan: "pro" }); // after the outcome succeeds, not on the click
logbeam("identify", "user_123");                        // Product mode only: your own id, never an email
logbeam("consent", "granted");                          // or "denied" to drop the queue and stored ids
logbeam("reset");                                       // forget ids, for example on sign-out`,
      ),
      p("Event names start with a letter and use letters, digits, `.`, `_`, `:` or `-`, up to 100 characters. Properties never add to your event count."),
    ],
  },
  {
    id: "automatic-events",
    icon: "external",
    title: "Outbound links and downloads",
    blocks: [
      p(
        "The script records two events with no code: `outbound_click` when a visitor clicks a link to another site, and `file_download` when they click a link to a file (PDF, Office documents, CSV, archives, installers, audio and video, or any link with a `download` attribute). Each carries the link as its `url` property, without the query string or `#fragment`. Add `data-links=\"false\"` to the tag to turn this off.",
      ),
    ],
  },
  {
    id: "options",
    icon: "settings",
    title: "Options",
    blocks: [
      {
        kind: "table",
        head: ["Attribute", "What it does"],
        rows: [
          ["data-key", "Required. Your project key, from the site's settings."],
          ["data-mode=\"product\"", "For sites in Product mode: an anonymous id and 30-minute sessions in localStorage, and identify() for signed-in users."],
          ["data-consent=\"required\"", "Sends and stores nothing until logbeam(\"consent\", \"granted\")."],
          ["data-endpoint", "Where events go, for serving LogBeam from your own domain."],
          ["data-dnt=\"false\"", "Ignore the browser's Do Not Track setting (respected by default)."],
          ["data-links=\"false\"", "Stop recording outbound link clicks and file downloads."],
        ],
      },
    ],
  },
  {
    id: "modes",
    icon: "shield",
    title: "Private or Product mode",
    blocks: [
      p("Each site has a tracking mode in its settings, and the tag must match it:"),
      {
        kind: "list",
        items: [
          "**Private** (the default): no cookies, nothing stored in the browser. Visitors are counted with a hash that changes every day, and IP addresses are never stored.",
          "**Product**: an anonymous id in `localStorage`, so visits, sessions, `identify` and revenue link up across days. Add `data-mode=\"product\"` to the tag.",
        ],
      },
    ],
  },
  {
    id: "check",
    icon: "check",
    title: "Check that it works",
    blocks: [
      p("Open the site's setup page in LogBeam (the **Finish setup** label at the top). Step 3 says **Waiting** until the first visit. Open your site in a browser: within a few seconds it turns green and says **Live**."),
      p("If it keeps waiting:"),
      {
        kind: "list",
        items: [
          "**The origin is not allowed.** Events are accepted only from the origins in the site's settings, such as `https://example.com` and `https://www.example.com`. Add a preview or local origin while testing.",
          "**Do Not Track is on** in your browser. The script sends nothing then. Turn it off to test, or add `data-dnt=\"false\"` if your policy allows it.",
          "**Consent is required** (`data-consent=\"required\"`) and has not been granted yet.",
          "**An ad blocker** blocks the script or the events. Serving them from your own domain with `data-endpoint` avoids most of these.",
          "**A Content Security Policy blocks it.** If your site sends one, add `https://cdn.logbeam.io` to `script-src` and `https://collect.logbeam.io` to `connect-src`.",
        ],
      },
    ],
  },
];

export function guide(slug: string): InstallGuide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export const guidePath = (g: Pick<InstallGuide, "slug">) => `/docs/install/${g.slug}`;
