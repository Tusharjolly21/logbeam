# Svelte

For Svelte 5 apps built with Vite, without SvelteKit. Using SvelteKit? See the [SvelteKit guide](./sveltekit.md). Keep the key in `.env` as `VITE_LOGBEAM_KEY=lb_live_...`.

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Start tracking

```ts
// src/main.ts
import { init } from "@logbeam/script";
import { mount } from "svelte";
import App from "./App.svelte";

init({ projectKey: import.meta.env.VITE_LOGBEAM_KEY });

export default mount(App, { target: document.getElementById("app")! });
```

Client-side routers that use the History API (such as `svelte-spa-router` in history mode) are recorded as page views automatically. Hash-based routers only count the first page: pass `autoTrack: false` and call `page()` on each route change.

## 3. Track events

```svelte
<script lang="ts">
  import { track } from "@logbeam/script";

  async function download() {
    await startDownload();
    track("report_downloaded", { format: "pdf" });
  }
</script>

<button onclick={download}>Download report</button>
```

## Product mode and consent

Pass `collectionMode: "product"` for sites in Product mode, then call `identify(user.id)` after sign-in and `reset()` after sign-out. For a consent banner, pass `consent: "required"` and call `setConsent("granted")` or `setConsent("denied")`.

Then [check that it works](./README.md#check-that-it-works).
