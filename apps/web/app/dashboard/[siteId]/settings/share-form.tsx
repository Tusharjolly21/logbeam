"use client";

import { useActionState, useEffect, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { BanIcon, ExternalIcon, LinkIcon, RefreshIcon } from "@/components/icons";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowTile, SettingsRow } from "@/components/settings/settings-ui";
import { disableShare, enableShare, regenerateShare, type ShareState } from "./share-actions";

/** The public link as one row: Create link, or the link with Copy and the rest (open, replace, turn off) in a "⋯" menu. */
export function ShareLinkRow({ siteId, token }: { siteId: string; token: string | null }) {
  const [on, turnOn, enabling] = useActionState<ShareState, FormData>(enableShare, {});
  const [renewed, renew] = useActionState<ShareState, FormData>(regenerateShare, {});
  const [off, turnOff] = useActionState<ShareState, FormData>(disableShare, {});
  // The link is built in the browser, so it uses the address the owner is on.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = token ? `${origin}/share/${token}` : "";
  const error = on.error ?? renewed.error ?? off.error;
  const hidden = <input type="hidden" name="siteId" value={siteId} />;

  if (!token) {
    return (
      <SettingsRow
        icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>}
        title="No public link yet"
        hint={error ? <span className="text-critical">{error}</span> : "Make one to share these numbers. You choose what it shows."}
        control={
          <form action={turnOn}>
            {hidden}
            <button type="submit" disabled={enabling} className="btn btn-primary btn-sm">
              {enabling ? "Creating…" : "Create link"}
            </button>
          </form>
        }
      />
    );
  }

  return (
    <SettingsRow
      icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>}
      title="Public link"
      hint={error ? <span className="text-critical">{error}</span> : <span className="block truncate font-mono">{url || "…"}</span>}
      control={
        <>
          <CopyButton text={url} label="Copy link" />
          <RowMenu label="More link actions">
            <a href={url} target="_blank" rel="noopener" className={MENU_ITEM}>
              <ExternalIcon width={15} height={15} />
              Open page
            </a>
            <form action={renew}>
              {hidden}
              <button type="submit" data-close className={MENU_ITEM}>
                <RefreshIcon width={15} height={15} />
                Replace link
              </button>
            </form>
            <MenuRule />
            <ConfirmDelete
              action={turnOff}
              title="Turn off the public link?"
              description="The page stops opening at once for everyone who has the link. You can make a new link later; it gets a new address."
              confirmLabel="Turn off link"
              pendingLabel="Turning off…"
              icon={<BanIcon />}
              trigger={
                <button type="button" data-close className={MENU_DANGER}>
                  <BanIcon width={15} height={15} />
                  Turn off link
                </button>
              }
            >
              {hidden}
            </ConfirmDelete>
          </RowMenu>
        </>
      }
    />
  );
}
