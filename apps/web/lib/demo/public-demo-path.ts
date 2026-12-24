// No imports: the Worker entry (worker/index.ts) reads this before the app is loaded, so it must stay tiny.

/** The demo's site id. Real ids are UUIDs, so this one can never belong to a customer. */
export const PUBLIC_DEMO_SITE_ID = "demo";

/** The demo dashboard itself. */
export const PUBLIC_DEMO_PATH = `/dashboard/${PUBLIC_DEMO_SITE_ID}`;
