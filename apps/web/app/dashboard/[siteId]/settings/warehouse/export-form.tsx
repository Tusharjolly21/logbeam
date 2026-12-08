"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { CheckIcon, ClockIcon, FileIcon, KeyIcon, LayersIcon, SettingsIcon, TrashIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import type { BrandId } from "@/lib/icons/brands";
import type { ExportFormat, Provider } from "@/lib/warehouse/types";
import type { ExportStatus, ExportView } from "@/lib/warehouse/view";
import { saveExport, stopExport, type ExportFormState } from "./actions";

const PROVIDERS: Record<Provider, { label: string; short: string; brand: BrandId; keysHint: string }> = {
  r2: {
    label: "Cloudflare R2",
    short: "R2",
    brand: "cloudflare",
    keysHint: "In Cloudflare, open R2, Manage API tokens, and create an Object Read & Write token for this bucket.",
  },
  s3: {
    label: "Amazon S3",
    short: "S3",
    brand: "amazons3",
    keysHint: "In AWS IAM, create an access key for a user allowed s3:PutObject on this bucket.",
  },
  gcs: {
    label: "Google Cloud Storage",
    short: "Cloud Storage",
    brand: "googlecloud",
    keysHint: "In Cloud Storage, open Settings, Interoperability, and create an HMAC key for a service account that can write to this bucket.",
  },
};

/** When this view is shown, the time and days are already formatted by the server for the site. */
export interface ExportPanelView extends ExportView {
  lastRunLabel: string | null;
  lastDayLabel: string | null;
}

const STATUS: Record<ExportStatus, { label: string; className: string }> = {
  exporting: { label: "Exporting", className: "border-good/30 bg-good/10 text-good" },
  waiting: { label: "Waiting for the first night", className: "border-accent/30 bg-accent/5 text-accent" },
  failing: { label: "Last run failed", className: "border-critical/35 bg-critical/10 text-critical" },
};

const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.8 } as const;

export function ExportPanel({ siteId, view, canEdit, ready }: { siteId: string; view: ExportPanelView | null; canEdit: boolean; ready: boolean }) {
  const [editing, setEditing] = useState(view === null);
  const reduce = useReducedMotion();
  const fade = reduce ? { initial: false as const, animate: { opacity: 1 } } : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 } };

  useEffect(() => {
    if (view === null) setEditing(true);
  }, [view]);

  if (!ready) {
    return (
      <div className="mt-4">
        <Notice tone="info">Warehouse export is not set up on this server. It needs LOGBEAM_SECRETS_KEY to keep the bucket keys sealed.</Notice>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {editing && canEdit ? (
        <motion.div key="form" {...fade} transition={SPRING}>
          <ExportForm siteId={siteId} current={view} onDone={() => setEditing(false)} onCancel={view ? () => setEditing(false) : undefined} />
        </motion.div>
      ) : view ? (
        <motion.div key="status" {...fade} transition={SPRING}>
          <ExportStatusPanel siteId={siteId} view={view} canEdit={canEdit} onEdit={() => setEditing(true)} />
        </motion.div>
      ) : (
        <motion.p key="none" {...fade} className="mt-4 text-sm text-muted">
          No export is set up. Owners and admins can set one up.
        </motion.p>
      )}
    </AnimatePresence>
  );
}

function ExportStatusPanel({ siteId, view, canEdit, onEdit }: { siteId: string; view: ExportPanelView; canEdit: boolean; onEdit: () => void }) {
  const p = PROVIDERS[view.provider];
  const status = STATUS[view.status];
  return (
    <div className="mt-5 space-y-4">
      <div className="inset flex flex-wrap items-center gap-4 p-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-1 ring-1 ring-line">
          <BrandMark id={p.brand} size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {p.label}
            <span className={`rounded-full border px-2 py-0.5 text-[0.7rem] font-medium ${status.className}`}>
              {view.status === "exporting" && <CheckIcon width={11} height={11} className="mr-0.5 inline -translate-y-px" />}
              {status.label}
            </span>
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-muted" title={view.destination}>
            {view.destination}
          </p>
        </div>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <Fact icon={<CheckIcon />} label="Written through" value={view.lastDayLabel ?? "No day yet"} />
        <Fact icon={<ClockIcon />} label="Last run" value={view.lastRunLabel ?? "Not run yet"} />
        <Fact icon={<KeyIcon />} label="Access key" value={`${view.keyHint} · ${view.format === "parquet" ? "Parquet" : "JSON lines"}`} />
      </dl>

      {view.lastError && (
        <Notice tone="critical" title="The last run failed." role="alert">
          {view.lastError} LogBeam tries again every hour; change the keys if they were removed or lost access.
        </Notice>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-sm" onClick={onEdit}>
            <SettingsIcon width={14} height={14} />
            Change keys or place
          </button>
          <StopButton siteId={siteId} />
        </div>
      )}
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2/60 px-3 py-2.5 ring-1 ring-line">
      <dt className="flex items-center gap-1.5 text-xs text-muted [&>svg]:size-3">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}

function StopButton({ siteId }: { siteId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, stop, stopping] = useActionState<ExportFormState, FormData>(stopExport, {});
  return confirming ? (
    <form action={stop} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="siteId" value={siteId} />
      <span className="text-sm text-muted">Stop exporting? Files already written stay in the bucket.</span>
      <button type="submit" disabled={stopping} className="btn btn-sm btn-danger">
        {stopping ? "Stopping…" : "Stop export"}
      </button>
      <button type="button" className="btn btn-sm" onClick={() => setConfirming(false)}>
        Keep it
      </button>
      {state.error && <span className="text-sm text-critical">{state.error}</span>}
    </form>
  ) : (
    <button type="button" className="btn btn-sm text-muted hover:text-critical" onClick={() => setConfirming(true)}>
      <TrashIcon width={14} height={14} />
      Stop export
    </button>
  );
}

function ExportForm({ siteId, current, onDone, onCancel }: { siteId: string; current: ExportPanelView | null; onDone: () => void; onCancel?: () => void }) {
  const [provider, setProvider] = useState<Provider>(current?.provider ?? "r2");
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
    <form action={save} className="mt-5 space-y-4">
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="provider" value={provider} />
      <input type="hidden" name="format" value={format} />
      <Segmented
        label="Storage"
        items={(Object.keys(PROVIDERS) as Provider[]).map((k) => ({ key: k, label: PROVIDERS[k].label, icon: <BrandMark id={PROVIDERS[k].brand} size={13} /> }))}
        value={provider}
        onChange={(k) => setProvider(k as Provider)}
      />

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
        <button type="submit" disabled={saving} className="btn btn-primary">
          <CheckIcon width={15} height={15} />
          {saving ? "Writing a check file…" : "Check and save"}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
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
