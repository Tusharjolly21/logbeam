"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { Reveal } from "@/components/install/parts";
import { BanIcon, CheckIcon, ClockIcon, FileIcon, KeyIcon, LayersIcon, ServerIcon, SettingsIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowBody, RowTile, SettingsRow, StatusPill, type StatusTone } from "@/components/settings/settings-ui";
import type { BrandId } from "@/lib/icons/brands";
import type { ExportFormat, Provider } from "@/lib/warehouse/types";
import type { ExportStatus, ExportView } from "@/lib/warehouse/view";
import { saveExport, stopExport, type ExportFormState } from "./actions";

const PROVIDERS: Record<Provider, { label: string; blurb: string; brand: BrandId; keysHint: string }> = {
  r2: {
    label: "Cloudflare R2",
    blurb: "No fees to read the files back out",
    brand: "cloudflare",
    keysHint: "In Cloudflare, open R2, Manage API tokens, and create an Object Read & Write token for this bucket.",
  },
  s3: {
    label: "Amazon S3",
    blurb: "Read it with Athena, Redshift or Snowflake",
    brand: "amazons3",
    keysHint: "In AWS IAM, create an access key for a user allowed s3:PutObject on this bucket.",
  },
  gcs: {
    label: "Google Cloud Storage",
    blurb: "Load it into BigQuery as partitions",
    brand: "googlecloud",
    keysHint: "In Cloud Storage, open Settings, Interoperability, and create an HMAC key for a service account that can write to this bucket.",
  },
};
const PROVIDER_KEYS = Object.keys(PROVIDERS) as Provider[];

/** When this view is shown, the time and days are already formatted by the server for the site. */
export interface ExportPanelView extends ExportView {
  lastRunLabel: string | null;
  lastDayLabel: string | null;
}

const STATUS: Record<ExportStatus, { label: string; tone: StatusTone }> = {
  exporting: { label: "Exporting", tone: "good" },
  waiting: { label: "Waiting for the first night", tone: "waiting" },
  failing: { label: "Last run failed", tone: "bad" },
};

const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.8 } as const;

const brandTile = (provider: Provider) => (
  <RowTile>
    <BrandMark id={PROVIDERS[provider].brand} size={20} />
  </RowTile>
);

/**
 * The rows of the Destination tray. With no export: one logo row per storage, each opening its form. With one: the
 * bucket with its status and a "⋯" menu (change, stop), then what it has written so far.
 */
export function ExportRows({ siteId, view, canEdit }: { siteId: string; view: ExportPanelView | null; canEdit: boolean }) {
  if (view) return <ExportStatusRows siteId={siteId} view={view} canEdit={canEdit} />;
  if (!canEdit) return <SettingsRow icon={<RowTile><ServerIcon width={16} height={16} /></RowTile>} title="No export is set up" hint="Owners and admins can set one up." />;
  return <ProviderRows siteId={siteId} />;
}

function ProviderRows({ siteId }: { siteId: string }) {
  const [open, setOpen] = useState<Provider | null>(null);
  return (
    <>
      {PROVIDER_KEYS.map((k) => {
        const isOpen = open === k;
        return (
          <SettingsRow
            key={k}
            id={`export-${k}`}
            icon={brandTile(k)}
            title={PROVIDERS[k].label}
            hint={PROVIDERS[k].blurb}
            control={
              <button type="button" className="btn btn-sm" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}>
                {isOpen ? "Cancel" : "Set up"}
              </button>
            }
          >
            <Reveal open={isOpen}>
              <RowBody>
                <ExportForm siteId={siteId} current={null} initialProvider={k} chooseProvider={false} onDone={() => setOpen(null)} />
              </RowBody>
            </Reveal>
          </SettingsRow>
        );
      })}
    </>
  );
}

function ExportStatusRows({ siteId, view, canEdit }: { siteId: string; view: ExportPanelView; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [stopped, stop] = useActionState<ExportFormState, FormData>(stopExport, {});
  const p = PROVIDERS[view.provider];
  const status = STATUS[view.status];
  const fact = (icon: ReactNode, title: string, value: string) => (
    <SettingsRow icon={<RowTile>{icon}</RowTile>} title={title} compact control={<span className="text-sm tabular-nums text-muted">{value}</span>} />
  );
  return (
    <>
      <SettingsRow
        icon={brandTile(view.provider)}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.label}
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </span>
        }
        hint={stopped.error ? <span className="text-critical">{stopped.error}</span> : <span className="block truncate font-mono" title={view.destination}>{view.destination}</span>}
        control={
          canEdit && (
            <RowMenu label="More export actions">
              <button type="button" data-close className={MENU_ITEM} onClick={() => setEditing(true)}>
                <SettingsIcon width={15} height={15} />
                Change keys or place
              </button>
              <MenuRule />
              <ConfirmDelete
                action={stop}
                title="Stop the export?"
                subject={view.destination}
                description="No new files are written after tonight. Files already in the bucket stay there."
                confirmLabel="Stop export"
                pendingLabel="Stopping…"
                icon={<BanIcon />}
                trigger={
                  <button type="button" data-close className={MENU_DANGER}>
                    <BanIcon width={15} height={15} />
                    Stop export
                  </button>
                }
              >
                <input type="hidden" name="siteId" value={siteId} />
              </ConfirmDelete>
            </RowMenu>
          )
        }
      >
        {view.lastError && !editing && (
          <RowBody>
            <Notice tone="critical" title="The last run failed." role="alert">
              {view.lastError} LogBeam tries again every hour; change the keys if they were removed or lost access.
            </Notice>
          </RowBody>
        )}
        <Reveal open={editing && canEdit}>
          <RowBody>
            <ExportForm siteId={siteId} current={view} initialProvider={view.provider} chooseProvider onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
          </RowBody>
        </Reveal>
      </SettingsRow>
      {fact(<CheckIcon width={16} height={16} />, "Written through", view.lastDayLabel ?? "No day yet")}
      {fact(<ClockIcon width={16} height={16} />, "Last run", view.lastRunLabel ?? "Not run yet")}
      {fact(<KeyIcon width={16} height={16} />, "Access key", `${view.keyHint} · ${view.format === "parquet" ? "Parquet" : "JSON lines"}`)}
    </>
  );
}

function ExportForm({
  siteId,
  current,
  initialProvider,
  chooseProvider,
  onDone,
  onCancel,
}: {
  siteId: string;
  current: ExportPanelView | null;
  initialProvider: Provider;
  /** Show the storage switch: when changing an export, which may move to another storage. */
  chooseProvider: boolean;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [provider, setProvider] = useState<Provider>(initialProvider);
  const [format, setFormat] = useState<ExportFormat>(current?.format ?? "parquet");
  const [prefix, setPrefix] = useState(current?.prefix ?? "logbeam");
  // Controlled, so a refused check keeps what was typed (React resets uncontrolled fields after a form action).
  const [locations, setLocations] = useState<Record<Provider, string>>({ r2: "", s3: "", gcs: "", ...(current ? { [current.provider]: current.location } : {}) });
  const [bucket, setBucket] = useState(current?.bucket ?? "");
  const [keyId, setKeyId] = useState("");
  const [secret, setSecret] = useState("");
  const [state, save, saving] = useActionState<ExportFormState, FormData>(saveExport, {});
  const reduce = useReducedMotion();
  const p = PROVIDERS[provider];

  useEffect(() => {
    if (state.saved) onDone();
  }, [state.saved, onDone]);

  const folder = prefix.trim().replace(/^\/+|\/+$/g, "");
  const path = `${folder ? `${folder}/` : ""}site=${siteId.slice(0, 8)}…/date=2026-12-07/events.${format === "parquet" ? "parquet" : "jsonl.gz"}`;

  return (
    <form action={save} className="space-y-4">
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="provider" value={provider} />
      <input type="hidden" name="format" value={format} />
      {chooseProvider && (
        <Segmented
          label="Storage"
          items={PROVIDER_KEYS.map((k) => ({ key: k, label: PROVIDERS[k].label, icon: <BrandMark id={PROVIDERS[k].brand} size={13} /> }))}
          value={provider}
          onChange={(k) => setProvider(k as Provider)}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <AnimatePresence initial={false} mode="popLayout">
          {provider !== "gcs" && (
            <motion.label
              key={provider}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
              transition={SPRING}
              className="block text-sm"
            >
              <span className="text-muted">{provider === "r2" ? "Account ID" : "Region"}</span>
              <input
                name={provider === "r2" ? "account_id" : "region"}
                required
                value={locations[provider]}
                onChange={(e) => setLocations((l) => ({ ...l, [provider]: e.target.value }))}
                placeholder={provider === "r2" ? "32 letters and digits, from the R2 overview" : "eu-central-1"}
                className="field mt-1 w-full font-mono text-sm"
                autoComplete="off"
                spellCheck={false}
              />
            </motion.label>
          )}
        </AnimatePresence>
        <motion.label layout={!reduce} transition={SPRING} className="block text-sm">
          <span className="text-muted">Bucket</span>
          <input name="bucket" required value={bucket} onChange={(e) => setBucket(e.target.value)} placeholder="analytics" className="field mt-1 w-full font-mono text-sm" autoComplete="off" spellCheck={false} />
        </motion.label>
        <motion.label layout={!reduce} transition={SPRING} className="block text-sm">
          <span className="text-muted">Folder (optional)</span>
          <input name="prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="logbeam" className="field mt-1 w-full font-mono text-sm" autoComplete="off" spellCheck={false} />
        </motion.label>
        <motion.div layout={!reduce} transition={SPRING} className="text-sm">
          <span className="text-muted">Format</span>
          <div className="mt-1">
            <Segmented
              label="Format"
              items={[
                { key: "parquet", label: "Parquet", icon: <LayersIcon /> },
                { key: "jsonl", label: "JSON lines", icon: <FileIcon /> },
              ]}
              value={format}
              onChange={(k) => setFormat(k as ExportFormat)}
            />
          </div>
        </motion.div>
      </div>

      <div className="inset px-3.5 py-2.5">
        <p className="text-xs text-muted">Each night&apos;s file lands at</p>
        <p className="mt-0.5 truncate font-mono text-xs text-ink">{path}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-muted">Access key ID</span>
          <input name="access_key_id" required value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder={current ? `Ends in ${current.keyHint.slice(1)}` : ""} className="field mt-1 w-full font-mono text-sm" autoComplete="off" spellCheck={false} />
        </label>
        <label className="block text-sm">
          <span className="text-muted">Secret access key</span>
          <input name="secret_access_key" type="password" required value={secret} onChange={(e) => setSecret(e.target.value)} className="field mt-1 w-full font-mono text-sm" autoComplete="new-password" spellCheck={false} />
        </label>
      </div>
      <p className="flex gap-1.5 text-xs leading-relaxed text-muted">
        <KeyIcon width={13} height={13} className="mt-0.5 shrink-0" />
        <span>
          {p.keysHint} The secret is sealed before it is stored and never shown again.
        </span>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
          {saving ? "Writing a check file…" : "Check and save"}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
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
