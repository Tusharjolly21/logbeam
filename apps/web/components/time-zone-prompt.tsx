"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setSiteTimeZone } from "@/app/sites/actions";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { timeZonePrompt, type TimeZonePromptText } from "@/lib/time-zone-prompt";
import { CloseIcon, GlobeIcon } from "./icons";

const keepKey = (siteId: string, siteTz: string) => `lb-keep-tz:${siteId}:${siteTz}`;

/**
 * Asks once, at the top of a site's pages, whether to switch the site to the viewer's own time zone when the two
 * differ (most often a site still on UTC, where "Today" starts at 5:30 AM in India). One click switches it; "Keep"
 * remembers the answer in this browser until the site's zone changes. Only shown after the first paint, since only
 * the browser knows the viewer's zone.
 */
export function TimeZonePrompt({ siteId, siteTimeZone, canEdit }: { siteId: string; siteTimeZone: string; canEdit: boolean }) {
  const [text, setText] = useState<TimeZonePromptText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const mine = browserTimeZone();
    let kept = false;
    try {
      kept = localStorage.getItem(keepKey(siteId, siteTimeZone)) === "1";
    } catch {}
    setText(mine && !kept ? timeZonePrompt(siteTimeZone, mine, new Date()) : null);
  }, [siteId, siteTimeZone]);

  if (!text) return null;

  const keep = () => {
    try {
      localStorage.setItem(keepKey(siteId, siteTimeZone), "1");
    } catch {}
    setText(null);
  };
  const switchZone = () =>
    start(async () => {
      const r = await setSiteTimeZone(siteId, text.viewerZone);
      if (!r.ok) return setError(r.error ?? "Could not change the time zone.");
      setText(null);
      router.refresh();
    });

  return (
    <div role="status" className="mb-4 rounded-2xl border border-line bg-surface-1 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 grow basis-64 gap-3">
          <GlobeIcon width={16} height={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          <div className="min-w-0">
            <p className="font-medium">{canEdit ? text.title : text.viewerTitle}</p>
            <p className="text-muted">{text.body}</p>
            {error && (
              <p role="alert" className="mt-1 text-critical">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:pl-7">
          {canEdit && (
            <>
              <button type="button" onClick={switchZone} disabled={pending} className="btn btn-sm btn-primary">
                {pending ? "Switching…" : text.switchLabel}
              </button>
              <button type="button" onClick={keep} disabled={pending} className="btn btn-sm">
                {text.keepLabel}
              </button>
            </>
          )}
          {!canEdit && (
            <button type="button" className="icon-btn -mr-1.5 shrink-0 rounded-full text-muted [&>svg]:size-4" aria-label="Close this notice" onClick={keep}>
              <CloseIcon />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
