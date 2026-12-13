"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { deleteSite, updateSite, type SiteFormState } from "../../../sites/actions";
import { Select } from "@/components/select";
import { CheckIcon, ChevronDownIcon, ClockIcon, GlobeIcon, LinkIcon, PersonIcon, ShieldIcon, TagIcon, TrashIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { RowBody, RowTile, SettingsGroup, SettingsRow } from "@/components/settings/settings-ui";
import { modeHint, originsSummary } from "@/lib/settings/general-view";
import { installPath } from "@/lib/install/paths";
import { MODE_INFO } from "@/lib/site-mode";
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

/** The time zone row: a searchable list ("kolkata", "india", "new york") and a one-click "Use my time zone". */
function TimeZoneRow({ defaultValue }: { defaultValue: string }) {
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
    <SettingsRow
      icon={<RowTile><ClockIcon width={16} height={16} /></RowTile>}
      title="Time zone"
      hint={`${zoneSummary(value)}. Days, charts and reports start at midnight here; changing it recounts past days`}
      control={
        <Select
          name="timezone"
          aria-label="Time zone"
          required
          value={value}
          onChange={setValue}
          options={options}
          icon={<GlobeIcon />}
          searchPlaceholder="Search a city or time zone"
          size="sm"
          className={FIELD_W}
        />
      }
    >
      {differs && mine && (
        <RowBody>
          <button type="button" onClick={() => setValue(mine)} className="btn btn-sm">
            <GlobeIcon width={14} height={14} />
            Use my time zone, {zonePlace(mine)} ({zoneOffsetLabel(mine)})
          </button>
        </RowBody>
      )}
    </SettingsRow>
  );
}

/** Width of a field at the end of a row; full width on a phone. */
const FIELD_W = "w-full sm:w-64";

/**
 * Under Tracking mode while a Private mode site is being switched to Product: the one thing left to do, which the setup
 * prompt does. (A Product mode site whose tag still sends no ids is told the same at the top of its pages.)
 */
function ProductTagNotice({ siteId }: { siteId: string }) {
  return (
    <div role="status" className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
      <p className="font-medium text-ink">After saving, update the tag on your pages</p>
      <p className="mt-0.5 text-muted">
        Copy the setup prompt on{" "}
        <Link href={installPath(siteId)} className="font-medium text-ink hover:underline">
          Set up
        </Link>{" "}
        and paste it into your coding agent: it updates the tag for you. Until then visits still count, they just don&apos;t join up with people.
      </p>
    </div>
  );
}

/** Allowed websites: the list in words, and the one-per-line editor on demand. Closed, the value still posts. */
function OriginsRow({ defaultValue }: { defaultValue: string }) {
  const [text, setText] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  return (
    <SettingsRow
      icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>}
      title="Allowed websites"
      hint={originsSummary(text)}
      control={
        <button type="button" className="btn btn-sm gap-1" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Done" : "Edit"}
          <ChevronDownIcon width={14} height={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      }
    >
      {!open && <input type="hidden" name="allowedOrigins" value={text} />}
      <Reveal open={open}>
        <RowBody>
          <label className="block">
            <span className="sr-only">Allowed websites, one per line</span>
            <textarea name="allowedOrigins" rows={3} required value={text} onChange={(e) => setText(e.target.value)} className="field font-mono text-xs" />
          </label>
          <p className="text-xs leading-relaxed text-muted">
            One per line, like https://example.com. Its http:// and www. versions count too, so there is no need to list them. Visits from other websites are refused. Your own machine (localhost, 127.0.0.1, 192.168.x.x) is quietly skipped; add it here to count it.
          </p>
        </RowBody>
      </Reveal>
    </SettingsRow>
  );
}

export function SiteSettingsForm({
  site,
}: {
  site: { id: string; name: string; mode: string; allowedOrigins: string; timezone: string };
}) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(updateSite, {});
  const v = state.values ?? site;
  const [mode, setMode] = useState(v.mode);
  return (
    <form action={action}>
      <input type="hidden" name="siteId" value={site.id} />
      <SettingsGroup
        title="Site"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {state.error ? (
              <p role="alert" className="mr-auto text-sm text-critical">
                {state.error}
              </p>
            ) : state.saved ? (
              <p role="status" className="mr-auto flex items-center gap-1.5 text-sm text-good">
                <CheckIcon width={14} height={14} /> Saved
              </p>
            ) : null}
            <button type="submit" disabled={pending} className="btn btn-primary btn-sm w-full justify-center py-2.5 sm:w-auto sm:py-[0.3rem]">
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        }
      >
        <SettingsRow
          icon={<RowTile><TagIcon width={16} height={16} /></RowTile>}
          title="Name"
          hint="Shown in the site switcher and on shared pages"
          control={
            <>
              <label htmlFor={`${site.id}-name`} className="sr-only">
                Name
              </label>
              <input id={`${site.id}-name`} name="name" required maxLength={100} defaultValue={v.name} className={`field ${FIELD_W} !py-1.5 text-sm`} />
            </>
          }
        />
        <SettingsRow
          icon={<RowTile>{mode === "product" ? <PersonIcon width={16} height={16} /> : <ShieldIcon width={16} height={16} />}</RowTile>}
          title="Tracking mode"
          hint={modeHint(mode)}
          control={
            <Select
              name="mode"
              aria-label="Tracking mode"
              defaultValue={v.mode}
              onChange={setMode}
              size="sm"
              className={FIELD_W}
              options={[
                { value: "private", label: `Private · ${MODE_INFO.private.plain.toLowerCase()}`, hint: "No cookies, no consent banner", icon: <ShieldIcon /> },
                { value: "product", label: `Product · ${MODE_INFO.product.plain.toLowerCase()}`, hint: "Signed-in users and sales", icon: <PersonIcon /> },
              ]}
            />
          }
        >
          {mode === "product" && site.mode !== "product" && (
            <RowBody>
              <ProductTagNotice siteId={site.id} />
            </RowBody>
          )}
        </SettingsRow>
        <TimeZoneRow defaultValue={v.timezone} />
        <OriginsRow defaultValue={v.allowedOrigins} />
      </SettingsGroup>
    </form>
  );
}

/** The last row of General: delete the site, after typing its domain. */
export function DeleteSiteRow({ siteId, domain }: { siteId: string; domain: string }) {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(deleteSite, {});
  return (
    <SettingsRow
      icon={<RowTile><TrashIcon width={16} height={16} /></RowTile>}
      title="Delete this website"
      hint={`Deletes every visit and report for ${domain} for good`}
      control={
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
            <button disabled={pending} className="btn btn-danger btn-sm">
              {pending ? "Deleting…" : "Delete…"}
            </button>
          }
        >
          <input type="hidden" name="siteId" value={siteId} />
        </ConfirmDelete>
      }
    >
      {state.error && (
        <p role="alert" className="px-4 pb-3 text-sm text-critical sm:pl-[4.125rem]">
          {state.error}
        </p>
      )}
    </SettingsRow>
  );
}
