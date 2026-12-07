# Script tag

Paste this into the `<head>` of every page. Copy it from the site's settings in LogBeam, where the key is already filled in.

```html
<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
```

Page views are counted on load and on every client-side navigation (`history.pushState`, `replaceState` and back/forward). `#hash` changes are ignored.

## Options

| Attribute | |
|---|---|
| `data-key` | Required. Your project key. |
| `data-mode="product"` | For sites in Product mode: anonymous id and 30-minute sessions in `localStorage`, enables `identify`. |
| `data-consent="required"` | Sends and stores nothing until `logbeam("consent", "granted")`. |
| `data-endpoint` | Where events go. See [Serve the script from your own domain](./self-hosting-the-script.md). |
| `data-dnt="false"` | Ignore the browser's Do Not Track setting. |

## Custom events

```html
<script>
  window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };
</script>
```

This stub, placed before the tag, queues calls made before the script loads. Then, anywhere:

```js
logbeam("track", "signup_completed", { plan: "pro" }); // after the outcome succeeds, not on the click
logbeam("identify", "user_123");                        // Product mode only: your own id, never an email
logbeam("consent", "granted");                          // or "denied" to drop the queue and stored ids
logbeam("reset");                                       // forget ids, for example on sign-out
```

Event names start with a letter and use letters, digits, `.`, `_`, `:` or `-`, up to 100 characters.
