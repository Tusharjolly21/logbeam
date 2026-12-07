# Astro

Keep the key in `.env` as `PUBLIC_LOGBEAM_KEY=lb_live_...`.

## Option A: the script tag

The simplest setup for content sites. Add it to the `<head>` of your base layout:

```astro
---
// src/layouts/Layout.astro
const key = import.meta.env.PUBLIC_LOGBEAM_KEY;
---

<html lang="en">
  <head>
    <script is:inline defer src="https://cdn.logbeam.io/script.js" data-key={key}></script>
  </head>
  <body>
    <slot />
  </body>
</html>
```

`is:inline` tells Astro to leave the tag as written instead of bundling it. Custom events use `logbeam("track", "name")`, see the [script tag guide](./script-tag.md).

## Option B: the npm package

```sh
npm install @logbeam/script
```

```astro
---
// src/layouts/Layout.astro
---

<html lang="en">
  <head>
    <script>
      import { init } from "@logbeam/script";
      init({ projectKey: import.meta.env.PUBLIC_LOGBEAM_KEY });
    </script>
  </head>
  <body>
    <slot />
  </body>
</html>
```

Astro bundles this script once and runs it in the browser. Then track events from any client script or island:

```ts
import { track } from "@logbeam/script";

document.querySelector("#signup-form")?.addEventListener("submit", () => {
  track("signup_submitted");
});
```

## View transitions

With Astro's `<ClientRouter />`, navigations go through the History API and are recorded as page views automatically. The script runs once, so do not mark it `data-astro-rerun`.

## Product mode and consent

Add `data-mode="product"` to the tag, or pass `collectionMode: "product"` to `init()`, for sites in Product mode. For a consent banner, use `data-consent="required"` with `logbeam("consent", "granted")`, or `consent: "required"` with `setConsent("granted")`.

Then [check that it works](./README.md#check-that-it-works).
