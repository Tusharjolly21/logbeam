"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { BrokenLinkIcon, ExternalIcon, GlobeIcon, LinkIcon, RefreshIcon, SettingsIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { Select } from "@/components/select";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowBody, RowTile, SettingsRow } from "@/components/settings/settings-ui";
import type { PropertyChoice, SearchConsoleView } from "@/lib/settings/search-console-view";
import { chooseProperty, disconnectSearchConsole, type PropertyFormState } from "./actions";

const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.8 } as const;
const SEARCH_CONSOLE_URL = "https://search.google.com/search-console";

const googleTile = (
  <RowTile>
    <BrandMark id="google" size={18} />
  </RowTile>
);

/** The "Connect Google" button: a plain link, so the browser leaves for Google's screen (no prefetch). */
export function ConnectGoogle({ href, label = "Connect Google", primary = true }: { href: string; label?: string; primary?: boolean }) {
  return (
    <a href={href} className={`btn btn-sm gap-2 ${primary ? "btn-primary" : ""}`}>
      <span className="flex size-[18px] items-center justify-center rounded-full bg-white" aria-hidden>
        <BrandMark id="google" size={12} />
      </span>
      {label}
    </a>
  );
}

/** "example.com" with a quiet "Domain" tag. */
function PropertyName({ choice }: { choice: PropertyChoice }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="truncate">{choice.name}</span>
      <span className="rounded-md border border-line px-1.5 py-px text-[11px] text-muted">{choice.kind}</span>
    </span>
  );
}

const KIND_HINT: Record<string, string> = {
  Domain: "Every page of the domain: all subdomains, http and https.",
  "URL prefix": "Only pages under this address.",
  Other: "A Search Console property.",
};

/** The rows of the "Google account" and "Property" trays, by state. */
export function SearchConsoleRows({ siteId, domain, view, connectHref, canEdit, connectedLabel }: { siteId: string; domain: string; view: SearchConsoleView; connectHref: string; canEdit: boolean; connectedLabel: string | null }) {
  if (view.kind === "unavailable") return null;
  if (view.kind === "disconnected")
    return (
      <SettingsRow
        icon={googleTile}
        title="Google Search Console"
        hint={canEdit ? `Sign in with a Google account that can see ${domain} in Search Console.` : "Owners, admins and members can connect Google."}
        control={canEdit && <ConnectGoogle href={connectHref} />}
      />
    );
  if (view.kind === "broken")
    return (
      <SettingsRow
        icon={googleTile}
        title={view.email || "Google account"}
        hint={<span className="text-critical">{view.reason}</span>}
        control={
          canEdit && (
            <>
              <ConnectGoogle href={connectHref} label="Reconnect" />
              <AccountMenu siteId={siteId} email={view.email} connectHref={connectHref} />
            </>
          )
        }
      />
    );
  return (
    <>
      <SettingsRow
        icon={googleTile}
        title={view.email || "Google account"}
        hint={connectedLabel ?? "Read-only access to Search Console."}
        compact
        control={canEdit && <AccountMenu siteId={siteId} email={view.email} connectHref={connectHref} />}
      />
      <PropertyRow siteId={siteId} domain={domain} view={view} canEdit={canEdit} />
    </>
  );
}

function AccountMenu({ siteId, email, connectHref }: { siteId: string; email: string; connectHref: string }) {
  return (
    <RowMenu label="More Google actions">
      <a href={connectHref} className={MENU_ITEM}>
        <RefreshIcon width={15} height={15} />
        Use another Google account
      </a>
      <a href={SEARCH_CONSOLE_URL} target="_blank" rel="noreferrer" className={MENU_ITEM}>
        <ExternalIcon width={15} height={15} />
        Open Search Console
      </a>
      <MenuRule />
      <ConfirmDelete
        action={disconnectSearchConsole}
        title="Disconnect Google?"
        subject={email || "Google account"}
        description="The Search report stops showing Google's numbers. Nothing changes in Search Console, and you can connect again any time."
        confirmLabel="Disconnect"
        pendingLabel="Disconnecting…"
        icon={<BrokenLinkIcon />}
        trigger={
          <button type="button" data-close className={MENU_DANGER}>
            <BrokenLinkIcon width={15} height={15} />
            Disconnect
          </button>
        }
      >
        <input type="hidden" name="siteId" value={siteId} />
      </ConfirmDelete>
    </RowMenu>
  );
}

/** The property row: the one in use with a "Change" button, or the picker while none is picked. */
function PropertyRow({ siteId, domain, view, canEdit }: { siteId: string; domain: string; view: Extract<SearchConsoleView, { kind: "pick" | "connected" }>; canEdit: boolean }) {
  const picking = view.kind === "pick";
  const [editing, setEditing] = useState(picking);
  const current = view.kind === "connected" ? view.property : null;
  return (
    <SettingsRow
      icon={
        <RowTile>
          <GlobeIcon width={16} height={16} />
        </RowTile>
      }
      title={current ? <PropertyName choice={current} /> : "Pick the property for this site"}
      hint={
        current
          ? current.matches
            ? KIND_HINT[current.kind]
            : `This property is not for ${domain}, so its numbers are for another site.`
          : `The Search Console property that holds ${domain}.`
      }
      control={
        canEdit &&
        current &&
        !editing && (
          <button type="button" className="btn btn-sm gap-1.5" onClick={() => setEditing(true)}>
            <SettingsIcon width={14} height={14} />
            Change
          </button>
        )
      }
    >
      <Reveal open={editing && canEdit}>
        <RowBody>
          <PropertyPicker siteId={siteId} domain={domain} view={view} onDone={() => setEditing(false)} onCancel={picking ? undefined : () => setEditing(false)} />
        </RowBody>
      </Reveal>
    </SettingsRow>
  );
}

function PropertyPicker({ siteId, domain, view, onDone, onCancel }: { siteId: string; domain: string; view: Extract<SearchConsoleView, { kind: "pick" | "connected" }>; onDone: () => void; onCancel?: () => void }) {
  const [state, save, saving] = useActionState<PropertyFormState, FormData>(chooseProperty, {});
  const reduce = useReducedMotion();
  const choices = view.choices;
  const current = view.kind === "connected" ? view.property.url : undefined;
  // Never preselect another site's property: with no match, the person chooses.
  const first = choices?.find((c) => c.matches)?.url;
  const [value, setValue] = useState(current ?? first ?? "");

  useEffect(() => {
    if (state.saved) onDone();
  }, [state.saved, onDone]);

  if (!choices)
    return (
      <Notice tone="warning" title="Google did not list the properties just now.">
        {view.listError ?? "Try again in a minute."}
      </Notice>
    );
  if (choices.length === 0)
    return (
      <Notice title={`${view.email || "This Google account"} has no Search Console property yet.`}>
        Add {domain} in{" "}
        <a href={SEARCH_CONSOLE_URL} target="_blank" rel="noreferrer" className="font-medium text-ink underline-offset-2 hover:underline">
          Search Console
        </a>{" "}
        and verify it, or connect a Google account that already has it. Google starts counting from the day it is added.
      </Notice>
    );

  const anyMatch = choices.some((c) => c.matches);
  return (
    <form action={save} className="space-y-3">
      <input type="hidden" name="siteId" value={siteId} />
      <div className="flex flex-wrap items-center gap-2">
        <Select
          name="property"
          aria-label="Search Console property"
          value={value}
          onChange={setValue}
          placeholder="Choose a property"
          className="min-w-0 flex-1 basis-64"
          searchPlaceholder={choices.length > 8 ? "Find a property" : undefined}
          options={choices.map((c, i) => ({
            value: c.url,
            label: c.name,
            hint: c.matches ? `${c.kind} · matches ${domain}` : c.kind,
            icon: c.matches ? <LinkIcon width={14} height={14} /> : <GlobeIcon width={14} height={14} />,
            dividerBefore: i > 0 && !c.matches && choices[i - 1]!.matches,
          }))}
        />
        <button type="submit" disabled={saving || !value} className="btn btn-primary btn-sm">
          {saving ? "Checking…" : "Use this property"}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {!anyMatch && <p className="text-xs leading-relaxed text-muted">None of these is for {domain}. Add it in Search Console, or connect the Google account that has it.</p>}
      <AnimatePresence>
        {state.error && (
          <motion.div key={state.error} initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <Notice tone="critical" role="alert">
              {state.error}
            </Notice>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
