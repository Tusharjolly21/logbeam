"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { KeyIcon } from "@/components/icons";
import { useActionState } from "react";
import { CopyButton } from "@/components/copy-button";
import { revokeRevenueKey, rotateRevenueKey, type RevenueKeyState } from "./revenue-actions";

/** Make, replace or remove the site's secret revenue key. A new key is shown once, here. */
export function RevenueKeyForm({ siteId, existing }: { siteId: string; existing: { prefix: string; createdAt: string } | null }) {
  const [made, make, making] = useActionState<RevenueKeyState, FormData>(rotateRevenueKey, {});
  const [gone, revoke, revoking] = useActionState<RevenueKeyState, FormData>(revokeRevenueKey, {});
  const has = existing !== null && !gone.revoked;
  const error = made.error ?? gone.error;
  return (
    <div className="mt-4 space-y-3">
      {made.key && (
        <div role="status" className="rounded-2xl border border-good/30 bg-good/5 p-4 text-sm">
          <p className="font-medium">Copy your key now. It is not shown again.</p>
          <div className="mt-2.5 flex items-center gap-2">
            <code className="inset min-w-0 flex-1 break-all px-3 py-2 font-mono text-xs">{made.key}</code>
            <CopyButton text={made.key} />
          </div>
        </div>
      )}
      <p className="text-sm text-muted">
        {has ? (
          <>
            Current key: <code className="text-ink">{made.key ? `${made.key.slice(0, 11)}…` : `${existing!.prefix}…`}</code>
          </>
        ) : (
          "No revenue key yet."
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <form action={make}>
          <input type="hidden" name="siteId" value={siteId} />
          <button type="submit" disabled={making} className="btn btn-primary">
            {making ? "Creating…" : has ? "Replace key" : "Create key"}
          </button>
        </form>
        {has && (
          <ConfirmDelete
            action={revoke}
            title="Remove the revenue key?"
            description="Payment webhooks that use it stop being accepted within a minute, so new sales stop showing until you add a new key. Sales already recorded stay."
            confirmLabel="Remove key"
            icon={<KeyIcon />}
            pendingLabel="Removing…"
            trigger={
              <button disabled={revoking} className="btn btn-danger">
                {revoking ? "Removing…" : "Remove key"}
              </button>
            }
          >
            <input type="hidden" name="siteId" value={siteId} />
          </ConfirmDelete>
        )}
      </div>
      {has && <p className="text-xs text-muted">Replacing or removing the key stops the old one within a minute.</p>}
      {error && (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
