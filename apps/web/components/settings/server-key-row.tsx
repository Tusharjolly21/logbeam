"use client";

import { useActionState } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { KeyIcon, RefreshIcon, TrashIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "./row-menu";
import { RowBody, RowTile, SettingsRow } from "./settings-ui";

export interface ServerKeyView {
  prefix: string;
  /** "Dec 9", already worded by the server. */
  made: string;
}

/** What a key action answers: the new key (only ever in the answer that made it), or an error. */
export interface ServerKeyState {
  error?: string;
  key?: string;
  revoked?: boolean;
}

type KeyAction = (prev: ServerKeyState, form: FormData) => Promise<ServerKeyState>;

export interface ServerKeyRowProps {
  siteId: string;
  existing: ServerKeyView | null;
  canEdit: boolean;
  rotate: KeyAction;
  revoke: KeyAction;
  /** Under the row while there is no key: when it is needed at all. */
  emptyHint: string;
  /** The environment variable the key goes in, "LOGBEAM_REVENUE_KEY". */
  envName: string;
  /** The remove dialog's sentence: what stops, and what stays. */
  removeText: string;
  /** How long the services that take the key keep accepting a replaced one. */
  stopsWithin: string;
  /** How many characters of a new key to show, matching the stored prefix. */
  prefixLength: number;
}

/**
 * A site's secret server key as one row: Create key, or its start and date with Replace and Remove in a "more" menu.
 * A new key is shown once, in a panel under the row.
 */
export function ServerKeyRow({ siteId, existing, canEdit, rotate, revoke: revokeAction, emptyHint, envName, removeText, stopsWithin, prefixLength }: ServerKeyRowProps) {
  const [made, make, making] = useActionState<ServerKeyState, FormData>(rotate, {});
  const [gone, revoke] = useActionState<ServerKeyState, FormData>(revokeAction, {});
  const has = (existing !== null || made.key !== undefined) && !gone.revoked;
  const error = made.error ?? gone.error;
  const shown = made.key ? `${made.key.slice(0, prefixLength)}…` : existing ? `${existing.prefix}…` : "";
  const siteInput = <input type="hidden" name="siteId" value={siteId} />;

  const hint = has ? (
    <>
      <code className="font-mono text-ink">{shown}</code> · {made.key ? "made just now" : `made ${existing?.made}`} · keep it on your server
    </>
  ) : (
    emptyHint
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
        title="Remove this key?"
        description={removeText}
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
            <p className="mt-2 text-xs text-muted">Save it as {envName} where your site runs. Replacing it stops the old one within {stopsWithin}.</p>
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
