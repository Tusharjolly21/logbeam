"use client";

import { useActionState, useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { disableShare, enableShare, regenerateShare, type ShareState } from "./share-actions";

/** Turn the public, read-only link on or off, copy it, or replace it. */
export function ShareForm({ siteId, token }: { siteId: string; token: string | null }) {
  const [on, turnOn, enabling] = useActionState<ShareState, FormData>(enableShare, {});
  const [renewed, renew, renewing] = useActionState<ShareState, FormData>(regenerateShare, {});
  const [off, turnOff, disabling] = useActionState<ShareState, FormData>(disableShare, {});
  // The link is built in the browser, so it uses the address the owner is on.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = token ? `${origin}/share/${token}` : "";
  const error = on.error ?? renewed.error ?? off.error;
  return (
    <div className="mt-4 space-y-3">
      {token ? (
        <>
          <div className="flex items-center gap-2">
            <code className="inset min-w-0 flex-1 truncate px-3 py-2 font-mono text-xs">{url || "…"}</code>
            <CopyButton text={url} label="Copy link" />
          </div>
          <div className="flex flex-wrap gap-2">
            <form action={renew}>
              <input type="hidden" name="siteId" value={siteId} />
              <button type="submit" disabled={renewing} className="btn">
                {renewing ? "Replacing…" : "Replace link"}
              </button>
            </form>
            <form action={turnOff}>
              <input type="hidden" name="siteId" value={siteId} />
              <button type="submit" disabled={disabling} className="btn btn-danger">
                {disabling ? "Turning off…" : "Turn off"}
              </button>
            </form>
          </div>
          <p className="text-xs text-muted">Replacing or turning off the link stops the old one at once.</p>
        </>
      ) : (
        <form action={turnOn}>
          <input type="hidden" name="siteId" value={siteId} />
          <button type="submit" disabled={enabling} className="btn btn-primary">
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
