"use client";

import { useActionState } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { KeyIcon, RefreshIcon, TrashIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowBody, RowTile, SettingsRow } from "@/components/settings/settings-ui";
import { revokeRevenueKey, rotateRevenueKey, type RevenueKeyState } from "./revenue-actions";

export interface RevenueKeyView {
  prefix: string;
  /** "Dec 9", already worded by the server. */
  made: string;
}

/**
 * The site's secret server key as one row: Create key, or its start and date with Replace and Remove in a "more" menu.
 * A new key is shown once, in a panel under the row.
 */
export function RevenueKeyRow({ siteId, existing, canEdit }: { siteId: string; existing: RevenueKeyView | null; canEdit: boolean }) {
  const [made, make, making] = useActionState<RevenueKeyState, FormData>(rotateRevenueKey, {});
  const [gone, revoke] = useActionState<RevenueKeyState, FormData>(revokeRevenueKey, {});
  const has = (existing !== null || made.key !== undefined) && !gone.revoked;
  const error = made.error ?? gone.error;
  const shown = made.key ? `${made.key.slice(0, 11)}…` : existing ? `${existing.prefix}…` : "";
  const siteInput = <input type="hidden" name="siteId" value={siteId} />;

  const hint = has ? (
    <>
      <code className="font-mono text-ink">{shown}</code> · {made.key ? "made just now" : `made ${existing?.made}`} · keep it on your server
    </>
  ) : (
    "Only needed when your own server sends the sales"
  );

  const control = !canEdit ? null : has ? (
    <RowMenu label="More key actions">
      <form action={make}>
        {siteInput}
        <button type="submit" data-close disabled={making} className={MENU_ITEM}>
          <RefreshIcon width={15} height={15} />
          {making ? "Replacing…" : "Replace key"}
        </button>
      </form>
      <MenuRule />
      <ConfirmDelete
        action={revoke}
        title="Remove the revenue key?"
        description="Sales your server sends with it stop being accepted within a minute, until you add a new key. Sales already recorded stay."
        confirmLabel="Remove key"
        pendingLabel="Removing…"
        icon={<KeyIcon />}
        trigger={
          <button type="button" data-close className={MENU_DANGER}>
            <TrashIcon width={15} height={15} />
            Remove key
          </button>
        }
      >
        {siteInput}
      </ConfirmDelete>
    </RowMenu>
  ) : (
    <form action={make}>
      {siteInput}
      <button type="submit" disabled={making} className="btn btn-sm">
        {making ? "Creating…" : "Create key"}
      </button>
    </form>
  );

  return (
    <SettingsRow icon={<RowTile><KeyIcon width={16} height={16} /></RowTile>} title="Server key" hint={hint} control={control}>
      <Reveal open={Boolean(made.key) && !gone.revoked}>
        <RowBody>
          <div role="status" className="rounded-xl border border-good/30 bg-good/5 p-3.5">
            <p className="text-sm font-medium">Copy your key now. It is not shown again.</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="inset min-w-0 flex-1 break-all px-3 py-2 font-mono text-xs">{made.key}</code>
              <CopyButton text={made.key ?? ""} />
            </div>
            <p className="mt-2 text-xs text-muted">Save it as LOGBEAM_REVENUE_KEY where your site runs. Replacing it stops the old one within a minute.</p>
          </div>
        </RowBody>
      </Reveal>
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-critical sm:pl-[4.125rem]">
          {error}
        </p>
      )}
    </SettingsRow>
  );
}
