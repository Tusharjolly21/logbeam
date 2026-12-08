/**
 * The script-tag build, served as script.js:
 *
 *   <script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
 *
 * Optional attributes: data-mode="product", data-consent="required",
 * data-endpoint="https://your-proxy/v1/events", data-dnt="false", and data-links="false" to stop
 * recording clicks on outbound links and file downloads.
 *
 * Calls made before the script loads are queued by this stub and replayed:
 *   window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };
 *   logbeam("track", "signup_completed", { plan: "pro" });
 *
 * In Product mode, logbeam("identify", "user_42", { plan: "pro" }) links the browser to your user
 * id and records facts about that user. logbeam("visitorId") returns the visitor's anonymous id once the script has
 * loaded. Send it to your server with an order so the payment is tied to the visits before it.
 */
import { autoTrack, createLogBeam, trackLinks, type CollectionMode, type Consent } from "./core.js";

type Command = [string, ...unknown[]];
type Stub = ((...args: unknown[]) => void) & { q?: ArrayLike<unknown>[] };

const w = window as unknown as { logbeam?: Stub };
const el = document.currentScript as HTMLScriptElement | null;
const d = el?.dataset ?? {};

if (d.key) {
  const lb = createLogBeam({
    projectKey: d.key,
    collectionMode: d.mode as CollectionMode | undefined,
    consent: d.consent as Consent | undefined,
    endpoint: d.endpoint,
    respectDoNotTrack: d.dnt !== "false",
  });

  const run = ([cmd, ...args]: Command): unknown => {
    switch (cmd) {
      case "track":
      case "identify":
        return lb[cmd](args[0] as string, args[1] as Record<string, unknown> | undefined);
      case "visitorId":
        return lb.visitorId();
      case "reset":
        return lb.reset();
      case "page":
        return lb.page();
      case "consent":
        lb.setConsent(args[0] as Consent);
        // Count the page the visitor is on once they agree.
        return args[0] === "granted" ? lb.page() : undefined;
    }
  };

  const pending = w.logbeam?.q ?? [];
  w.logbeam = (...args: unknown[]) => run(args as Command);
  autoTrack(lb);
  if (d.links !== "false") trackLinks(lb);
  for (const args of Array.from(pending)) run(Array.from(args) as Command);
}
