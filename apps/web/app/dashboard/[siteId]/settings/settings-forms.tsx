"use client";

import { useActionState } from "react";
import { deleteSite, updateSite, type SiteFormState } from "../../../sites/actions";

/** Zone names the browser knows, with UTC first. Falls back to UTC alone on older runtimes. */
const TIME_ZONES: string[] = (() => {
  try {
    return ["UTC", ...Intl.supportedValuesOf("timeZone").filter((z) => z !== "UTC")];
  } catch {
    return ["UTC"];
  }
})();

const input = "mt-1 block w-full rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";

export function SiteSettingsForm({ site }: { site: { id: string; name: string; mode: string; allowedOrigins: string; timezone: string } }) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(updateSite, {});
  const v = state.values ?? site;
  return (
    <form action={action} className="mt-3 space-y-4">
      <input type="hidden" name="siteId" value={site.id} />
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" required maxLength={100} defaultValue={v.name} className={input} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Tracking mode</span>
        <select name="mode" defaultValue={v.mode} className={input}>
          <option value="private">Private: no cookies or storage</option>
          <option value="product">Product: anonymous id in the browser, identify()</option>
        </select>
        <span className="mt-1 block text-xs text-muted">Also update data-mode in your snippet when you switch to Product.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Allowed origins</span>
        <textarea name="allowedOrigins" rows={3} required defaultValue={v.allowedOrigins} className={`${input} font-mono text-xs`} />
        <span className="mt-1 block text-xs text-muted">One per line, like https://example.com. Events from other origins are rejected.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Time zone</span>
        <input name="timezone" list="timezones" required defaultValue={v.timezone} autoComplete="off" className={input} />
        <datalist id="timezones">
          {TIME_ZONES.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
        <span className="mt-1 block text-xs text-muted">
          Times in visitor lists and journeys, and the active-times heatmap, use this zone. Charts and counts stay per UTC day, so they do not change.
        </span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      {state.saved && !state.error && (
        <p role="status" className="text-sm text-good">
          Saved.
        </p>
      )}
      <button type="submit" disabled={pending} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export function DeleteSiteForm({ siteId, domain }: { siteId: string; domain: string }) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(deleteSite, {});
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="siteId" value={siteId} />
      <label className="block min-w-56 flex-1">
        <span className="text-xs text-muted">Type {domain} to confirm</span>
        <input name="confirm" autoComplete="off" required className={input} />
      </label>
      <button type="submit" disabled={pending} className="rounded-md border border-critical px-4 py-2 text-sm font-medium text-critical disabled:opacity-60">
        {pending ? "Deleting…" : "Delete site"}
      </button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
