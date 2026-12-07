# SvelteKit

Keep the key in `.env` as `PUBLIC_LOGBEAM_KEY=lb_live_...` (the `PUBLIC_` prefix makes it available in the browser; the key is public).

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Start tracking

Start LogBeam in the root layout. `onMount` only runs in the browser.

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import { PUBLIC_LOGBEAM_KEY } from "$env/static/public";
  import { init } from "@logbeam/script";
  import { onMount } from "svelte";

  let { children } = $props();

  onMount(() => {
    init({ projectKey: PUBLIC_LOGBEAM_KEY });
  });
</script>

{@render children()}
```

Client-side navigations (links and `goto`) are recorded as page views automatically.

## 3. Track events

```svelte
<script lang="ts">
  import { track } from "@logbeam/script";

  async function save() {
    await fetch("/api/projects", { method: "POST" });
    track("project_created");
  }
</script>

<button onclick={save}>Create project</button>
```

`track` does nothing during server rendering, and calls made before the layout mounts are queued.

## Product mode and consent

Pass `collectionMode: "product"` for sites in Product mode, then call `identify(user.id)` after sign-in and `reset()` after sign-out. For a consent banner, pass `consent: "required"` and call `setConsent("granted")` or `setConsent("denied")`.

To serve the script and events from your own domain, see [Serve the script from your own domain](./self-hosting-the-script.md#sveltekit).

Then [check that it works](./README.md#check-that-it-works).
