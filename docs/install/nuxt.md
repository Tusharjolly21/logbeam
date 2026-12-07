# Nuxt

For Nuxt 3 and 4. Add the key to `.env` as `NUXT_PUBLIC_LOGBEAM_KEY=lb_live_...`.

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Expose the key to the browser

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  runtimeConfig: {
    public: {
      logbeamKey: "", // set by NUXT_PUBLIC_LOGBEAM_KEY
    },
  },
});
```

## 3. Start tracking

A plugin with the `.client` suffix runs only in the browser:

```ts
// plugins/logbeam.client.ts
import { init } from "@logbeam/script";

export default defineNuxtPlugin(() => {
  init({ projectKey: useRuntimeConfig().public.logbeamKey });
});
```

Navigations with `<NuxtLink>` and `navigateTo` are recorded as page views automatically.

## 4. Track events

```vue
<script setup lang="ts">
import { track } from "@logbeam/script";

async function startTrial() {
  await $fetch("/api/trial", { method: "POST" });
  track("trial_started");
}
</script>

<template>
  <button @click="startTrial">Start free trial</button>
</template>
```

`track` does nothing during server rendering, so it is safe in shared code.

## Product mode and consent

Pass `collectionMode: "product"` for sites in Product mode, then call `identify(user.id)` after sign-in and `reset()` after sign-out. For a consent banner, pass `consent: "required"` and call `setConsent("granted")` or `setConsent("denied")`.

To serve the script and events from your own domain with Nitro route rules, see [Serve the script from your own domain](./self-hosting-the-script.md#nuxt).

Then [check that it works](./README.md#check-that-it-works).
