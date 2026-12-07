"use client";

import { useActionState } from "react";
import { CopyButton } from "@/components/copy-button";
import { createWebhookEndpoint, disconnectWebhook, saveWebhookSecret, type WebhookState } from "./webhook-actions";

export interface WebhookEndpoint {
  url: string;
  hasSecret: boolean;
}

/**
 * Connects Dodo Payments in two steps, because Dodo shows the signing secret only after our URL is
 * added there: make LogBeam's webhook URL, then paste the secret Dodo shows for it.
 */
export function DodoWebhookForm({ siteId, endpoint }: { siteId: string; endpoint: WebhookEndpoint | null }) {
  const [created, create, creating] = useActionState<WebhookState, FormData>(createWebhookEndpoint, {});
  const [saved, save, saving] = useActionState<WebhookState, FormData>(saveWebhookSecret, {});
  const [gone, disconnect, disconnecting] = useActionState<WebhookState, FormData>(disconnectWebhook, {});
  const error = created.error ?? saved.error ?? gone.error;
  const hidden = (
    <>
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="provider" value="dodo" />
    </>
  );

  if (!endpoint)
    return (
      <div className="mt-4 space-y-3">
        <form action={create}>
          {hidden}
          <button type="submit" disabled={creating} className="btn btn-primary">
            {creating ? "Creating…" : "Connect Dodo Payments"}
          </button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    );

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm">
        Status:{" "}
        {endpoint.hasSecret ? (
          <span className="font-medium text-good">Connected</span>
        ) : (
          <span className="font-medium text-warning">Waiting for the signing secret</span>
        )}
      </p>
      <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed">
        <li>
          In your Dodo Payments dashboard, add a webhook endpoint with this URL, and send it <code className="text-ink">payment.succeeded</code> and{" "}
          <code className="text-ink">refund.succeeded</code>.
          <div className="mt-2 flex items-center gap-2">
            <code className="inset min-w-0 flex-1 break-all px-3 py-2 font-mono text-xs">{endpoint.url}</code>
            <CopyButton text={endpoint.url} />
          </div>
        </li>
        <li>
          Copy the endpoint&apos;s signing secret from Dodo (it starts with <code className="text-ink">whsec_</code>) and save it here.{" "}
          {endpoint.hasSecret && "Saving a new one replaces the old one; the URL stays the same."}
          <form action={save} className="mt-2 flex flex-wrap items-center gap-2">
            {hidden}
            <label htmlFor="dodo-secret" className="sr-only">
              Dodo signing secret
            </label>
            <input id="dodo-secret" name="secret" type="password" autoComplete="off" spellCheck={false} placeholder="whsec_…" required className="field min-w-0 flex-1 font-mono text-xs" />
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Saving…" : endpoint.hasSecret ? "Replace secret" : "Save secret"}
            </button>
          </form>
          {saved.saved && (
            <p role="status" className="mt-1.5 text-xs text-good">
              Saved. New payments will show up under Revenue.
            </p>
          )}
        </li>
      </ol>
      <form action={disconnect}>
        {hidden}
        <button type="submit" disabled={disconnecting} className="btn btn-danger btn-sm">
          {disconnecting ? "Disconnecting…" : "Disconnect Dodo Payments"}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
