# Install LogBeam

Two ways to add LogBeam to a site. Both send the same events and both work with single-page apps.

| | Script tag | npm package |
|---|---|---|
| Setup | Paste one line into `<head>` | `npm install @logbeam/script`, call `init()` once |
| Custom events | `logbeam("track", "signup_completed")` | `track("signup_completed")` |
| Best for | Any site, no build step | Apps with a bundler, typed calls, events from components |

Your **project key** (`lb_live_…`) is in the site's settings in LogBeam. It is public: it only lets your allowed origins send events and cannot read data, so it is fine to ship in browser code.

## Guides

- [Script tag](./script-tag.md), for any site
- [React](./react.md) (Vite, Create React App, React Router)
- [Next.js](./nextjs.md) (App Router and Pages Router)
- [Vue](./vue.md)
- [Nuxt](./nuxt.md)
- [Svelte](./svelte.md)
- [SvelteKit](./sveltekit.md)
- [Astro](./astro.md)
- [Serve the script from your own domain](./self-hosting-the-script.md)

## Check that it works

Open the site's settings in LogBeam. Under the snippet, a live check says **Waiting for the first event** and the site shows **On hold** in the header. Open your site in a browser: within a few seconds the check turns green and says **Receiving events**.

If it stays on hold:

- **The origin is not allowed.** Events are accepted only from the origins listed in the site's settings (for example `https://example.com` and `https://www.example.com`). Add your preview or local origin, such as `http://localhost:5173`, while testing, and remove it afterwards so development visits do not count.
- **Do Not Track is on** in your browser. The script sends nothing then. Turn it off to test, or set `data-dnt="false"` / `respectDoNotTrack: false` if your policy allows it.
- **Consent is required** (`data-consent="required"` or `consent: "required"`) and has not been granted yet.
- **An ad blocker** blocks the CDN or the collector. [Serving the script from your own domain](./self-hosting-the-script.md) avoids most of these.

## Private or Product mode

Each site has a tracking mode, and the script must match it:

- **Private** (default): no cookies, nothing stored in the browser. Visitors are counted per day.
- **Product**: an anonymous id in `localStorage`, so visits, sessions, `identify()` and revenue link up across days. Add `data-mode="product"` to the tag, or `collectionMode: "product"` to `init()`.
