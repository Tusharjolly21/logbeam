"use client";

import { useActionState, useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { BanIcon, ExternalIcon, LinkIcon, MoreIcon, RefreshIcon } from "@/components/icons";
import { Menu } from "@/components/menu";
import { disableShare, enableShare, regenerateShare, type ShareState } from "./share-actions";

const ITEM = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none";

/** The public link: create it, copy it, and the rest (open, replace, turn off) behind a quiet "more" menu. */
export function ShareForm({ siteId, token }: { siteId: string; token: string | null }) {
  const [on, turnOn, enabling] = useActionState<ShareState, FormData>(enableShare, {});
  const [renewed, renew] = useActionState<ShareState, FormData>(regenerateShare, {});
  const [off, turnOff] = useActionState<ShareState, FormData>(disableShare, {});
  // The link is built in the browser, so it uses the address the owner is on.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = token ? `${origin}/share/${token}` : "";
  const error = on.error ?? renewed.error ?? off.error;
  return (
    <div className="mt-4 space-y-2">
      {token ? (
        <>
          <div className="flex items-center gap-2">
            <div className="inset flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
              <LinkIcon width={14} height={14} className="shrink-0 text-muted" />
              <code className="min-w-0 flex-1 truncate font-mono text-xs">{url || "…"}</code>
            </div>
            <CopyButton text={url} label="Copy link" />
            <Menu
              label="More link actions"
              summaryClassName="btn btn-sm !px-0 h-[34px] w-[34px]"
              summary={<MoreIcon width={16} height={16} />}
              panelClassName="right-0 top-full mt-1.5 w-52 rounded-xl border border-line bg-[var(--surface-1)] p-1 shadow-[var(--shadow-pop)]"
            >
              <a href={url} target="_blank" rel="noopener" className={ITEM}>
                <ExternalIcon width={15} height={15} className="text-muted" />
                Open page
              </a>
              <form action={renew}>
                <input type="hidden" name="siteId" value={siteId} />
                <button type="submit" data-close className={ITEM}>
                  <RefreshIcon width={15} height={15} className="text-muted" />
                  Replace link
                </button>
              </form>
              <div className="mx-2 my-1 border-t border-dashed border-line" />
              <form action={turnOff}>
                <input type="hidden" name="siteId" value={siteId} />
                <button type="submit" data-close className={`${ITEM} text-critical`}>
                  <BanIcon width={15} height={15} />
                  Turn off link
                </button>
              </form>
            </Menu>
          </div>
          <p className="text-xs text-muted">Replacing or turning off the link stops the old one at once.</p>
        </>
      ) : (
        <form action={turnOn}>
          <input type="hidden" name="siteId" value={siteId} />
          <button type="submit" disabled={enabling} className="btn btn-primary">
            <LinkIcon width={15} height={15} />
            {enabling ? "Creating…" : "Create public link"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
