"use client";

import type { RevenueProvider } from "@logbeam/sites";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { BanIcon, KeyIcon, LinkIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowBody, RowTile, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { providerStatus } from "@/lib/settings/revenue-view";
import { createWebhookEndpoint, disconnectWebhook, saveWebhookSecret, type WebhookState } from "./webhook-actions";

export interface WebhookEndpoint {
  url: string;
  hasSecret: boolean;
}

export interface ProviderRowProps {
  siteId: string;
  provider: RevenueProvider;
  name: string;
  blurb: string;
  events: string[];
  secretFrom: string;
  endpoint: WebhookEndpoint | null;
  /** Owners, admins and members connect; viewers only see the status. */
  canEdit: boolean;
  /** False until the site is in Product mode and the server can store secrets: Connect is off then. */
  available: boolean;
}

/** A numbered step inside the setup panel. */
function Step({ n, title, children }: { n: number; title: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-line bg-[var(--surface-2)] text-[0.65rem] font-medium tabular-nums text-muted" aria-hidden>
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm">{title}</p>
        {children}
      </div>
    </li>
  );
}

/**
 * A payment provider as one row: its logo, its name and status, and Connect, or a "more" menu once added. Connecting
 * takes two steps, because providers show the signing secret only after our URL is added there: Connect makes
 * LogBeam's webhook URL, and the panel under the row asks for the secret the provider shows for it.
 */
export function ProviderRow({ siteId, provider, name, blurb, events, secretFrom, endpoint, canEdit, available }: ProviderRowProps) {
  const [created, create, creating] = useActionState<WebhookState, FormData>(createWebhookEndpoint, {});
  const [saved, save, saving] = useActionState<WebhookState, FormData>(saveWebhookSecret, {});
  const [gone, disconnect] = useActionState<WebhookState, FormData>(disconnectWebhook, {});
  const status = providerStatus(endpoint);
  // The setup panel is open while the secret is missing, and on demand once connected.
  const [open, setOpen] = useState(status === "waiting");
  useEffect(() => setOpen(status === "waiting"), [status]);
  const error = created.error ?? saved.error ?? gone.error;
  const hidden = (
    <>
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="provider" value={provider} />
    </>
  );

  const menu = canEdit && endpoint && (
    <RowMenu label={`More ${name} actions`}>
      {status === "connected" && (
        <button type="button" data-close className={MENU_ITEM} onClick={() => setOpen(true)}>
          <KeyIcon width={15} height={15} />
          Webhook URL and secret
        </button>
      )}
      {status === "connected" && <MenuRule />}
      <ConfirmDelete
        action={disconnect}
        title={`Disconnect ${name}?`}
        description={`New payments from ${name} stop reaching LogBeam at once. Sales already recorded stay, and you can connect it again later.`}
        confirmLabel="Disconnect"
        pendingLabel="Disconnecting…"
        icon={<BanIcon />}
        trigger={
          <button type="button" data-close className={MENU_DANGER}>
            <BanIcon width={15} height={15} />
            Disconnect
          </button>
        }
      >
        {hidden}
      </ConfirmDelete>
    </RowMenu>
  );

  const control =
    status === "off" ? (
      canEdit ? (
        <form action={create}>
          {hidden}
          <button type="submit" disabled={creating || !available} className="btn btn-sm">
            {creating ? "Connecting…" : "Connect"}
          </button>
        </form>
      ) : (
        <StatusPill tone="off">Not connected</StatusPill>
      )
    ) : (
      <>
        {status === "connected" ? <StatusPill tone="good">Connected</StatusPill> : <StatusPill tone="waiting">Finish setup</StatusPill>}
        {menu}
      </>
    );

  const hint = status === "connected" ? "Payments and refunds arrive by themselves" : status === "waiting" ? `Add LogBeam in ${name}, then paste its signing secret` : blurb;

  return (
    <SettingsRow id={`payments-${provider}`} icon={<RowTile><BrandMark id={provider} size={20} /></RowTile>} title={name} hint={hint} control={control}>
      {endpoint && canEdit && (
        <Reveal open={open}>
          <RowBody>
            <ol className="space-y-4">
              <Step n={1} title={`Add this endpoint in your ${name} dashboard`}>
                <div className="flex items-center gap-2">
                  <div className="inset flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
                    <LinkIcon width={14} height={14} className="shrink-0 text-muted" aria-hidden />
                    <code className="min-w-0 flex-1 truncate font-mono text-xs">{endpoint.url}</code>
                  </div>
                  <CopyButton text={endpoint.url} />
                </div>
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  Send it
                  {events.map((e) => (
                    <code key={e} className="rounded-md border border-line bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[0.7rem] text-ink">
                      {e}
                    </code>
                  ))}
                </p>
              </Step>
              <Step n={2} title="Paste its signing secret">
                <form action={save} className="flex flex-wrap items-center gap-2">
                  {hidden}
                  <label htmlFor={`${provider}-secret`} className="sr-only">
                    {name} signing secret
                  </label>
                  <input id={`${provider}-secret`} name="secret" type="password" autoComplete="off" spellCheck={false} placeholder="whsec_…" required className="field min-w-48 flex-1 font-mono text-xs" />
                  <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                    {saving ? "Saving…" : endpoint.hasSecret ? "Replace secret" : "Save secret"}
                  </button>
                </form>
                <p className="text-xs text-muted" role={saved.saved ? "status" : undefined}>
                  {saved.saved ? "Saved. New payments will show up under Revenue." : `It starts with whsec_ and is shown in ${secretFrom}. LogBeam stores it encrypted.`}
                </p>
              </Step>
            </ol>
            {status === "connected" && (
              <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
                Done
              </button>
            )}
          </RowBody>
        </Reveal>
      )}
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-critical sm:pl-[4.125rem]">
          {error}
        </p>
      )}
    </SettingsRow>
  );
}
