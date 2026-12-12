# @logbeam/script

The browser tracker for [LogBeam](https://github.com/Tusharjolly21/logbeam), privacy-friendly web and product analytics. Page views (including single-page-app navigation), custom events, consent and Do Not Track, batched and sent with `sendBeacon` when the page is hidden. Under 2 KB gzipped, no dependencies.

## Install

```sh
npm install @logbeam/script
```

Prefer no build step? Use the script tag from your site's settings instead:

```html
<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
```

## Quick start

Call `init` once, in code that runs in the browser. Page views are recorded from then on, including client-side navigation.

```ts
import { init, track } from "@logbeam/script";

init({ projectKey: "lb_live_..." });

// After the outcome, not on the click:
track("signup_completed", { plan: "pro" });
```

- `init` does nothing on the server, so it is safe in server-rendered apps. Calling it again returns the first instance, so React Strict Mode and hot reloads do not count twice.
- `track`, `identify` and the other calls can be made from anywhere. Calls made before `init` in the browser are kept (up to 100) and sent once it runs. Calls made on the server are dropped.

## Framework guides

Step-by-step setup for [React](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/react.md), [Next.js](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/nextjs.md), [Vue](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/vue.md), [Nuxt](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/nuxt.md), [Svelte](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/svelte.md), [SvelteKit](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/sveltekit.md) and [Astro](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/astro.md).

## Options

| Option | Default | |
|---|---|---|
| `projectKey` | required | The public key from your site's settings (`lb_live_…`). It only lets your allowed origins send events, it cannot read data. |
| `collectionMode` | `"private"` | Must match the site's mode in LogBeam. `"private"` stores nothing in the browser. `"product"` keeps an anonymous id in `localStorage` so visits, sessions and `identify` link up. |
| `consent` | `"granted"` | `"required"` sends nothing until `setConsent("granted")`. |
| `respectDoNotTrack` | `true` | Sends nothing when the browser has Do Not Track on. |
| `endpoint` | `https://collect.logbeam.io/v1/events` | Where events go: your self-hosted collector or a proxy on your own domain. |
| `autoTrack` | `true` | Set to `false` to record page views yourself with `page()`. |
| `trackLinks` | `true` | Records `outbound_click` (a link to another site) and `file_download` (a link to a PDF, ZIP or other file) with the link as `url`, without its query string. Set to `false` to stop. |
| `flushDelay` | `1000` | Milliseconds to wait before sending queued events. |

## API

| Call | |
|---|---|
| `init(options)` | Starts tracking and returns the instance. |
| `track(name, props?)` | Records a custom event. Names start with a letter and use letters, digits, `.`, `_`, `:` or `-` (up to 100 characters). |
| `identify(userId, traits?)` | Product mode only: links this browser to your own user id, so its visits before and after sign-in, and on other devices, belong to one person. `traits` are facts about that user, such as `{ plan: "pro" }`; a later call overwrites the keys it sends. Never send emails or names. |
| `visitorId()` | Product mode only: the anonymous id, to send to your server with an order so revenue is tied to the visits before it. |
| `setConsent("granted" \| "denied")` | Updates consent. `"denied"` drops queued events and forgets stored ids. |
| `reset()` | Forgets stored ids, for example on sign-out. |
| `page()` | Records a page view for the current URL. Only needed with `autoTrack: false`. |
| `flush()` | Sends queued events now. |

For full control, `createLogBeam(options)` returns an instance without starting anything, `autoTrack(instance)` hooks it to the History API, and `trackLinks(instance)` records outbound link and file download clicks.

## Web vitals

An optional add-on measures Core Web Vitals (LCP, INP, CLS, FCP and TTFB) once per page load and sends them when the visitor leaves the page. They appear on the dashboard's Web vitals tab and don't count toward your plan's events. With the script tag, add the add-on next to the tracker (under 1 KB gzipped):

```html
<script defer src="https://cdn.logbeam.io/vitals.js"></script>
```

With npm, call `trackVitals()` once after `init()`:

```ts
import { init, trackVitals } from "@logbeam/script";
init({ projectKey: "lb_live_..." });
trackVitals();
```

## Scroll depth

Another optional add-on (under 0.5 KB gzipped) records how far down each page visitors scroll. The dashboard shows it per page on the Overview. It doesn't count toward your plan's events either.

```html
<script defer src="https://cdn.logbeam.io/scroll.js"></script>
```

With npm, call `trackScroll()` once after `init()`.

## Site problems

A third optional add-on shows where a site is broken or annoying: pages that were not found (with the page or site that linked there), rage clicks (3 or more quick clicks on the same spot) and forms people started but left (with the last field they touched). It never reads what visitors type: forms and fields are named by their id, name or label. The dashboard shows it on the Problems page, and it doesn't count toward your plan's events. With the script tag (under 2 KB gzipped):

```html
<script defer src="https://cdn.logbeam.io/problems.js"></script>
```

With npm, after `init()`:

```ts
import { trackProblems } from "@logbeam/script";
trackProblems();
```

A page counts as not found when the server answered 404, or its title or main heading says so ("404", "Page not found"). If your not found page says neither, add `<meta name="logbeam-404">` to it.

## Not counting your own visits

Open any page of your site once with `#logbeam=ignore` at the end of its address, for example `https://example.com/#logbeam=ignore`, on each phone and browser you use. That browser is then never counted, on any network, until its site data is cleared; a private window counts again. Open `#logbeam=count` to be counted again. LogBeam's Excluded traffic settings give you the link.

## Serving the script yourself

The package ships the script-tag build at `@logbeam/script/script.js`, so you can serve it from your own domain instead of the CDN. Copy `node_modules/@logbeam/script/dist/script.js` into your public folder as part of your build, and point the tag at it:

```html
<script defer src="/js/script.js" data-key="lb_live_..." data-endpoint="https://example.com/lb/events"></script>
```

`data-endpoint` (or the `endpoint` option) sends events to a proxy on your domain or to your own collector. See [Serve the script from your own domain](https://github.com/Tusharjolly21/logbeam/blob/main/docs/install/self-hosting-the-script.md) for Next.js, Nuxt, SvelteKit and nginx setups.

## License

MIT
