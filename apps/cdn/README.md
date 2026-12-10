# @logbeam/cdn

`cdn.logbeam.io`: serves the tracking script and its add-ons as static files on Cloudflare (Workers static
assets, no Worker code runs).

| File | Built from |
| --- | --- |
| `/script.js` | `packages/script` (`dist/script.js`), the file every install snippet loads |
| `/vitals.js` | `packages/script` (`dist/vitals.js`), the optional web vitals add-on |
| `/scroll.js` | `packages/script` (`dist/scroll.js`), the optional scroll depth add-on |
| `/problems.js` | `packages/script` (`dist/problems.js`), the optional site problems add-on (not found pages, rage clicks, forms left) |

Scripts are cached for an hour in browsers, with a day of stale-while-revalidate at Cloudflare, so a release
reaches every site within the hour. Headers are in `src/files.ts` (written to `public/_headers`).

```sh
pnpm --filter @logbeam/script build && pnpm --filter @logbeam/cdn build   # fill public/
pnpm --filter @logbeam/cdn exec wrangler dev                               # serve it on localhost:8787
pnpm --filter @logbeam/cdn cf:deploy                                       # build and deploy (the Deploy workflow does this)
```
