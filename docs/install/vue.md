# Vue

For Vue 3 apps built with Vite, with or without Vue Router. Using Nuxt? See the [Nuxt guide](./nuxt.md). Keep the key in `.env` as `VITE_LOGBEAM_KEY=lb_live_...`.

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Start tracking

```ts
// src/main.ts
import { init } from "@logbeam/script";
import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";

init({ projectKey: import.meta.env.VITE_LOGBEAM_KEY });

createApp(App).use(router).mount("#app");
```

Vue Router navigations (`createWebHistory`) are recorded as page views automatically. With `createWebHashHistory` only the first page is counted, because `#hash` changes are ignored: switch to web history, or call `page()` from `router.afterEach` and pass `autoTrack: false`.

## 3. Track events

```vue
<script setup lang="ts">
import { track } from "@logbeam/script";

async function subscribe() {
  await api.subscribe();
  track("newsletter_subscribed");
}
</script>

<template>
  <button @click="subscribe">Subscribe</button>
</template>
```

## Product mode and consent

Pass `collectionMode: "product"` for sites in Product mode, then call `identify(user.id)` after sign-in and `reset()` after sign-out. For a consent banner, pass `consent: "required"` and call `setConsent("granted")` or `setConsent("denied")`.

Then [check that it works](./README.md#check-that-it-works).
