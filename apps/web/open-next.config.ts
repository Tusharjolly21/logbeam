// Builds the app for Cloudflare Workers (`pnpm cf:build`). See https://opennext.js.org/cloudflare.
// No incremental cache: every page is rendered per request (dashboards are force-dynamic), and the
// icon proxy caches through HTTP headers, so nothing needs an R2 bucket.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig();
