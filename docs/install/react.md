# React

For React apps without a server framework: Vite, Create React App, or React Router in SPA mode. Using Next.js? See the [Next.js guide](./nextjs.md).

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Start tracking

Call `init()` once, before rendering. With Vite, keep the key in `.env` as `VITE_LOGBEAM_KEY=lb_live_...`.

```tsx
// src/main.tsx
import { init } from "@logbeam/script";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

init({ projectKey: import.meta.env.VITE_LOGBEAM_KEY });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

Page views for route changes are recorded automatically, whatever router you use, because routers change the URL through the History API. Create React App users: use `process.env.REACT_APP_LOGBEAM_KEY`.

## 3. Track events

```tsx
import { track } from "@logbeam/script";

async function onSubmit(form: FormData) {
  await api.signUp(form);
  track("signup_completed", { plan: String(form.get("plan")) });
}
```

Call `track` after the outcome succeeds, not on the button click, so the number means what it says.

## Product mode

If the site is in Product mode, pass `collectionMode: "product"` to `init()`, then link signed-in users with your own id (never an email):

```tsx
import { identify, reset } from "@logbeam/script";

identify(user.id); // after sign-in
reset();           // after sign-out
```

## Consent

```tsx
import { init, setConsent } from "@logbeam/script";

init({ projectKey: import.meta.env.VITE_LOGBEAM_KEY, consent: "required" });

// In your consent banner:
setConsent("granted"); // or "denied"
```

Then [check that it works](./README.md#check-that-it-works).
