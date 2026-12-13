"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { LiveSiteMark } from "@/components/live-site-mark";
import { GlobeIcon } from "@/components/icons";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { zoneSummary } from "@/lib/timezone-names";
import { ModeCards } from "@/components/install/mode-choice";
import { siteMode } from "@/lib/site-mode";
import { createSite, type SiteFormState } from "../actions";

/** Waits this long after the last key before showing the typed site's icon, so a half-typed domain fetches nothing. */
const SETTLE_MS = 350;

const input = "field mt-1.5";

/**
 * The add-site form with its heading. The mark above the heading follows the domain field: a dotted
 * globe until it holds a domain, then that site's own logo or favicon.
 */
export function NewSiteForm({ heading }: { heading: ReactNode }) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(createSite, {});
  const v = state.values ?? {};
  const [typed, setTyped] = useState(v.domain ?? "");
  const [domain, setDomain] = useState(typed);
  useEffect(() => {
    const t = setTimeout(() => setDomain(typed), SETTLE_MS);
    return () => clearTimeout(t);
  }, [typed]);
  // The adder's own zone, read in the browser after the first paint (the server cannot know it), so the
  // site's "Today" starts at their midnight. Without scripts the field stays empty and the site starts in UTC.
  const [zone, setZone] = useState("");
  useEffect(() => setZone(browserTimeZone() ?? ""), []);
  return (
    <>
      <LiveSiteMark domain={domain} />
      {heading}
      <form action={action} className="mt-6 space-y-5">
        <label className="block">
          <span className="text-sm font-medium">Domain</span>
          <input name="domain" required placeholder="example.com" defaultValue={v.domain} autoComplete="off" className={input} onChange={(e) => setTyped(e.currentTarget.value)} />
          <span className="mt-1.5 block text-xs text-muted">Without https:// or a path. example.com covers www.example.com too.</span>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Name <span className="font-normal text-muted">(optional)</span></span>
          <input name="name" maxLength={100} placeholder="Shown in the site switcher" defaultValue={v.name} className={input} />
        </label>
        <fieldset>
          <legend className="text-sm font-medium">What do you want to see?</legend>
          <span className="mt-0.5 block text-xs text-muted">You can switch later. The setup prompt always writes the tag that matches.</span>
          <div className="mt-2.5">
            <ModeCards defaultMode={siteMode(v.mode ?? "private")} />
          </div>
        </fieldset>
        <input type="hidden" name="timezone" value={zone} />
        {zone && (
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
            <GlobeIcon width={14} height={14} className="mt-px shrink-0" aria-hidden />
            <span>
              Days and times will follow your time zone, {zoneSummary(zone)}. You can change it later in the site&apos;s settings.
            </span>
          </p>
        )}
        {state.error && (
          <p role="alert" className="text-sm text-critical">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
          {pending ? "Adding…" : "Add site"}
        </button>
      </form>
    </>
  );
}
