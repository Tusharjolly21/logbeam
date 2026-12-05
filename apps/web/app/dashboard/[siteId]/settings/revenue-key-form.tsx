"use client";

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
    <div className="mt-3 space-y-3">
      {made.key && (
        <div role="status" className="rounded-lg border border-good/40 bg-good/5 p-3 text-sm">
          <p className="font-medium">Copy your key now. It is not shown again.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-surface-0 px-2 py-1.5 text-xs">{made.key}</code>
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
          <button type="submit" disabled={making} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {making ? "Creating…" : has ? "Replace key" : "Create key"}
          </button>
        </form>
        {has && (
          <form action={revoke}>
            <input type="hidden" name="siteId" value={siteId} />
            <button type="submit" disabled={revoking} className="rounded-md border border-critical px-4 py-2 text-sm font-medium text-critical disabled:opacity-60">
              {revoking ? "Removing…" : "Remove key"}
            </button>
          </form>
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
