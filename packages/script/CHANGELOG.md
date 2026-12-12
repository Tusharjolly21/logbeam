# Changelog

All notable changes to `@logbeam/script`. The package follows [semantic versioning](https://semver.org): while it is 0.x, a minor version can include breaking changes, and each one is listed here.

## Unreleased

- Leave out your own browser on any network: open any page of your site once with `#logbeam=ignore` at the end of its address and that browser is never counted again (kept in the site's localStorage as `lb_ignore`). `#logbeam=count` undoes it. Works for the script tag and npm alike.
- The script-tag files get a second minify pass with terser after esbuild.
- Pages the browser prerenders (Chrome loads a page it guesses you will open next, from the address bar, bookmarks or the new tab page) are no longer counted unless the visitor actually opens them: nothing is sent until then. Custom env objects can opt in with the new optional `waitUntilShown()`.
- Web vitals add-on: `vitals.js` for the script tag and `trackVitals()` for npm send LCP, INP, CLS, FCP and TTFB as one `web_vitals` event per page load.
- Site problems add-on: `problems.js` for the script tag and `trackProblems()` for npm send not found pages (`lb:not_found`, with where the visitor came from), rage clicks (`lb:rage_click`) and forms started but left (`lb:form_left`, with the last field touched) or sent (`lb:form_sent`). Nothing typed is ever read.
- Scroll depth add-on: `scroll.js` for the script tag and `trackScroll()` for npm send how far down each page the visitor got as a `scroll_depth` event.
- Outbound link clicks (`outbound_click`) and file downloads (`file_download`) are recorded automatically, with the link as `url` (no query string or fragment). Turn off with `trackLinks: false` or `data-links="false"`. Also exported: `trackLinks()` and `linkEvent()`.
- The script-tag build now targets ES2020 (every browser released since 2020), which keeps it under 2 KB gzipped.

## 0.1.0

First public release.

- `init()` starts tracking once per page, does nothing on the server, and queues calls made before it runs.
- Module-level `track`, `identify`, `page`, `reset`, `setConsent`, `flush` and `visitorId`.
- `createLogBeam()` and `autoTrack()` for apps that manage their own instance.
- ES module and CommonJS builds with type declarations, and the script-tag build at `@logbeam/script/script.js`.
