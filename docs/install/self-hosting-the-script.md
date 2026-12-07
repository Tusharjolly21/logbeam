# Serve the script from your own domain

By default the script loads from `cdn.logbeam.io` and sends events to `collect.logbeam.io`. Serving both from your own domain makes LogBeam first-party: fewer ad blockers drop it, and no third-party host appears in your page. There are three pieces, and you can do any of them:

1. [Serve the script file yourself](#1-serve-the-script-file-yourself), or bundle it with the npm package.
2. [Send events through your own domain](#2-send-events-through-your-own-domain) with `data-endpoint` and a proxy.
3. [Send events to your own collector](#3-send-events-to-your-own-collector), if you self-host LogBeam.

Pick a neutral path for the proxy. Paths with words like `analytics` or `track` are on blocklists; this guide uses `/lb/`, but any path works.

## 1. Serve the script file yourself

**With the npm package** there is nothing to serve: `@logbeam/script` is bundled into your app. Skip to step 2.

**With the script tag**, copy the script-tag build into your static files. It ships in the npm package, so it updates with your dependencies:

```sh
npm install @logbeam/script
cp node_modules/@logbeam/script/dist/script.js public/lb/script.js
```

Run the copy as part of your build (for example a `prebuild` script in `package.json`) so it stays current, then point the tag at it:

```html
<script defer src="/lb/script.js" data-key="lb_live_..."></script>
```

Or proxy the CDN file instead of copying it, as in the examples below.

## 2. Send events through your own domain

The script sends `POST` requests to the endpoint with your key in the query string (`/v1/events?key=lb_live_…`). Point it at a path on your domain:

```html
<script defer src="/lb/script.js" data-key="lb_live_..." data-endpoint="/lb/events"></script>
```

```ts
init({ projectKey: "lb_live_...", endpoint: "/lb/events" });
```

Then forward that path to the collector. A proxy must:

- forward the **query string** (it carries the key) and the request body unchanged;
- keep the browser's **`Origin`** and **`User-Agent`** headers (events are only accepted from your allowed origins, and the user agent becomes device, browser and OS);
- send the visitor's address in **`X-Forwarded-For`**.

> **Note for LogBeam Cloud:** the hosted collector does not read the address your proxy forwards yet. Proxied events are counted, but they all arrive from your proxy's address, so the country shows your proxy's location and, in Private mode, visitors with the same browser on the same day can be counted as one. Until this is supported, proxy only the script file (step 1) for LogBeam Cloud, or [run your own collector](#3-send-events-to-your-own-collector), which supports forwarded addresses today.

### Next.js

```js
// next.config.mjs
export default {
  async rewrites() {
    return [
      { source: "/lb/script.js", destination: "https://cdn.logbeam.io/script.js" },
      { source: "/lb/events", destination: "https://collect.logbeam.io/v1/events" },
    ];
  },
};
```

Rewrites keep the query string and headers.

### Nuxt

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  routeRules: {
    "/lb/script.js": { proxy: "https://cdn.logbeam.io/script.js" },
    "/lb/events": { proxy: "https://collect.logbeam.io/v1/events" },
  },
});
```

### SvelteKit

A server route forwards the events:

```ts
// src/routes/lb/events/+server.ts
import type { RequestHandler } from "./$types";

const COLLECTOR = "https://collect.logbeam.io/v1/events";

export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
  const res = await fetch(`${COLLECTOR}${url.search}`, {
    method: "POST",
    body: await request.text(),
    headers: {
      "content-type": request.headers.get("content-type") ?? "text/plain",
      origin: request.headers.get("origin") ?? url.origin,
      "user-agent": request.headers.get("user-agent") ?? "",
      "x-forwarded-for": getClientAddress(),
    },
  });
  return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json" } });
};
```

With the npm package you only need this route; with the script tag, also copy the script file (step 1).

### nginx

```nginx
location = /lb/script.js {
  proxy_pass https://cdn.logbeam.io/script.js;
  proxy_set_header Host cdn.logbeam.io;
  proxy_ssl_server_name on;
}

location = /lb/events {
  proxy_pass https://collect.logbeam.io/v1/events;
  proxy_set_header Host collect.logbeam.io;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_ssl_server_name on;
}
```

nginx passes the query string through to `proxy_pass`.

## 3. Send events to your own collector

If you run the LogBeam collector yourself (`apps/collector`), point the endpoint at it:

```html
<script defer src="/lb/script.js" data-key="lb_live_..." data-endpoint="https://collect.example.com/v1/events"></script>
```

When the collector sits behind a reverse proxy or load balancer, start it with `LOGBEAM_TRUST_PROXY=1` so it reads the visitor's address from `X-Forwarded-For` (the first address in the list). Without it the collector uses the connection's address, so clients cannot spoof theirs. Only set it when every request reaches the collector through your proxy.

## Check it

Open your site with the browser's network tab: `script.js` and the `events` request should both go to your domain, and the events request should answer `202`. The install check in the site's settings turns green when the first event arrives.
