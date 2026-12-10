"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { useActionState, useEffect, useMemo, useState } from "react";
import { CodeBlock } from "@/components/code-block";
import { deleteSite, updateSite, type SiteFormState } from "../../../sites/actions";
import { Select } from "@/components/select";
import { GlobeIcon, PersonIcon, ShieldIcon } from "@/components/icons";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { sameZone, zoneLongName, zoneOffsetLabel, zoneOptions, zonePlace, zoneSummary } from "@/lib/timezone-names";

/** Zone ids this runtime knows. Falls back to UTC alone on older runtimes. */
function knownZones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
}

/**
 * The time zone picker: a searchable list ("kolkata", "india", "new york") with each zone's name and offset, and
 * a one-click "Use my time zone" when the viewer's own zone differs from the chosen one.
 */
function TimeZoneField({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  // The viewer's zone is only known in the browser, after the first paint.
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => setMine(browserTimeZone()), []);
  const options = useMemo(() => {
    const list = zoneOptions(knownZones(), new Date(), mine ? [mine] : []);
    // The saved zone always shows by its own id, even when this runtime lists it under an alias.
    return list.some((o) => o.value === value) ? list : [...list, { value, label: zonePlace(value), hint: `${zoneLongName(value)} · ${zoneOffsetLabel(value)}` }];
  }, [mine, value]);
  const differs = mine !== null && !sameZone(mine, value);
  return (
    <div>
      <span className="text-sm font-medium">Time zone</span>
      <Select
        name="timezone"
        aria-label="Time zone"
        required
        value={value}
        onChange={setValue}
        options={options}
        icon={<GlobeIcon />}
        searchPlaceholder="Search a city or time zone"
        className="mt-1.5 w-full"
      />
      <span className="mt-1.5 block text-xs text-muted">
        {zoneSummary(value)}. Every day on the dashboard starts at midnight here: &quot;Today&quot;, charts, visitor counts, sessions, email reports and exports, and every time
        shown in lists. Changing it recounts past days in the new zone.
      </span>
      {differs && mine && (
        <button type="button" onClick={() => setValue(mine)} className="btn btn-sm mt-2">
          Use my time zone, {zonePlace(mine)} ({zoneOffsetLabel(mine)})
        </button>
      )}
    </div>
  );
}

const input = "field mt-1.5";

/**
 * Under Tracking mode while a Private mode site is being switched to Product: the tag it will need. (A Product mode
 * site whose tag still sends no ids gets the same tag in the notice at the top of every page.)
 */
function ProductTagNotice({ tag }: { tag: string }) {
  return (
    <div role="status" className="mt-3 rounded-xl border border-line bg-surface-2 p-3 text-xs">
      <p className="font-medium text-ink">Product mode needs data-mode=&quot;product&quot; on your tag</p>
      <p className="mt-0.5 text-muted">Put this tag on your pages after saving. Until then visits are still counted, just not linked to signed-in users.</p>
      <div className="mt-2.5">
        <CodeBlock label="Your LogBeam tag" text={tag} copyLabel="Copy tag" />
      </div>
    </div>
  );
}

export function SiteSettingsForm({
  site,
  productTag,
}: {
  site: { id: string; name: string; mode: string; allowedOrigins: string; timezone: string };
  productTag: string;
}) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(updateSite, {});
  const v = state.values ?? site;
  const [mode, setMode] = useState(v.mode);
  return (
    <form action={action} className="mt-4 space-y-5">
      <input type="hidden" name="siteId" value={site.id} />
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" required maxLength={100} defaultValue={v.name} className={input} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Tracking mode</span>
        <Select
          name="mode"
          aria-label="Tracking mode"
          defaultValue={v.mode}
          onChange={setMode}
          className="mt-1.5 w-full"
          options={[
            { value: "private", label: "Private", hint: "No cookies or storage", icon: <ShieldIcon /> },
            { value: "product", label: "Product", hint: "Anonymous id in the browser, identify()", icon: <PersonIcon /> },
          ]}
        />
        <span className="mt-1.5 block text-xs text-muted">Switching changes the script tag: copy the setup prompt from Install again and give it to your coding agent.</span>
      </label>
      {mode === "product" && site.mode !== "product" && <ProductTagNotice tag={productTag} />}
      <label className="block">
        <span className="text-sm font-medium">Allowed origins</span>
        <textarea name="allowedOrigins" rows={3} required defaultValue={v.allowedOrigins} className={`${input} font-mono text-xs`} />
        <span className="mt-1.5 block text-xs text-muted">One per line, like https://example.com. Events from other origins are rejected. Visits from your own machine (localhost, 127.0.0.1, 192.168.x.x) are quietly skipped and never warned about; add one here to count it.</span>
      </label>
      <TimeZoneField defaultValue={v.timezone} />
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
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export function DeleteSiteForm({ siteId, domain }: { siteId: string; domain: string }) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(deleteSite, {});
  return (
    <div className="mt-4 space-y-3">
      <ConfirmDelete
        action={action}
        title="Delete this website?"
        subject={domain}
        description={
          <>
            Every visit, page view, goal, funnel and report for {domain} is deleted for good, and new visits stop being counted. <span className="font-medium text-ink">This cannot be undone.</span>
          </>
        }
        confirmLabel="Delete website"
        typeToConfirm={domain}
        trigger={
          <button disabled={pending} className="btn btn-danger">
            {pending ? "Deleting…" : "Delete website…"}
          </button>
        }
      >
        <input type="hidden" name="siteId" value={siteId} />
      </ConfirmDelete>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
    </div>
  );
}
