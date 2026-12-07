# Next.js

Works with the App Router and the Pages Router. Keep the key in `.env.local` as `NEXT_PUBLIC_LOGBEAM_KEY=lb_live_...` (the `NEXT_PUBLIC_` prefix makes it available in the browser; the key is public).

## 1. Install

```sh
npm install @logbeam/script
```

## 2. Start tracking

### App Router

Create a small client component that starts LogBeam once:

```tsx
// app/logbeam.tsx
"use client";

import { init } from "@logbeam/script";
import { useEffect } from "react";

export function LogBeam() {
  useEffect(() => {
    init({ projectKey: process.env.NEXT_PUBLIC_LOGBEAM_KEY ?? "" });
  }, []);
  return null;
}
```

Render it in the root layout:

```tsx
// app/layout.tsx
import { LogBeam } from "./logbeam";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <LogBeam />
      </body>
    </html>
  );
}
```

### Pages Router

```tsx
// pages/_app.tsx
import { init } from "@logbeam/script";
import type { AppProps } from "next/app";
import { useEffect } from "react";

export default function App({ Component, pageProps }: AppProps) {
  useEffect(() => {
    init({ projectKey: process.env.NEXT_PUBLIC_LOGBEAM_KEY ?? "" });
  }, []);
  return <Component {...pageProps} />;
}
```

`init()` runs once per page load: Strict Mode's double effects and Fast Refresh do not count twice. Navigations with `<Link>` and `router.push` are recorded as page views automatically.

## 3. Track events

From any client component:

```tsx
"use client";

import { track } from "@logbeam/script";

export function UpgradeButton() {
  async function upgrade() {
    await fetch("/api/upgrade", { method: "POST" });
    track("upgrade_completed", { plan: "pro" });
  }
  return <button onClick={upgrade}>Upgrade</button>;
}
```

Calls made before `init()` runs (child effects run before the root layout's) are queued and sent once it starts. Calls in server components or route handlers do nothing: track server-side outcomes from the browser after the response comes back.

## Without the npm package

`next/script` loads the CDN build instead:

```tsx
// app/layout.tsx
import Script from "next/script";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="https://cdn.logbeam.io/script.js" data-key={process.env.NEXT_PUBLIC_LOGBEAM_KEY} strategy="afterInteractive" />
      </body>
    </html>
  );
}
```

To serve the script and events from your own domain with Next.js rewrites, see [Serve the script from your own domain](./self-hosting-the-script.md#nextjs).

## Product mode and consent

Pass `collectionMode: "product"` for sites in Product mode, then call `identify(user.id)` after sign-in and `reset()` after sign-out. For a consent banner, pass `consent: "required"` and call `setConsent("granted")` or `setConsent("denied")`.

Then [check that it works](./README.md#check-that-it-works).
