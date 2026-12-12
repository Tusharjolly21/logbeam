"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { CopyButton } from "@/components/copy-button";
import { ArrowDownIcon, BellIcon, BoltIcon, LinkIcon, MailIcon, PlusIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { RemoveMenu } from "@/components/settings/remove-menu";
import { RowTile, SettingsRow } from "@/components/settings/settings-ui";
import type { AlertChannel, AlertKind } from "@/lib/alerts/types";
import type { AlertRow } from "@/lib/alerts/view";
import { addAlert, removeAlert, type AlertFormState } from "./actions";

const KINDS: Record<AlertKind, { label: string; icon: ReactNode }> = {
  spike: { label: "Traffic spike", icon: <BoltIcon /> },
  drop: { label: "Traffic drop", icon: <ArrowDownIcon /> },
};

const CHANNELS: Record<AlertChannel, { label: string; icon: ReactNode; placeholder: string; hint: string }> = {
  email: { label: "Email", icon: <MailIcon />, placeholder: "", hint: "Sent to every owner and admin, and to the confirmed addresses under Who gets alert emails." },
  slack: {
    label: "Slack",
    icon: <BrandMark id="slack" size={13} />,
    placeholder: "https://hooks.slack.com/services/…",
    hint: "In Slack, add the Incoming Webhooks app to a channel and paste its URL here.",
  },
  webhook: {
    label: "Webhook",
    icon: <LinkIcon />,
    placeholder: "https://example.com/hooks/logbeam",
    hint: "LogBeam POSTs JSON signed with a secret you see once, after adding.",
  },
};

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;

/** The rows of the Alerts tray: each alert with a "⋯" menu to remove it, then a row that opens the add form. */
export function AlertRows({ siteId, alerts, urlChannels, canEdit }: { siteId: string; alerts: AlertRow[]; urlChannels: boolean; canEdit: boolean }) {
  const reduce = useReducedMotion();
  return (
    <>
      {alerts.length === 0 && (
        <SettingsRow icon={<RowTile><BellIcon width={16} height={16} /></RowTile>} title="No alerts yet" hint="Add one to hear about a spike or a drop without watching the dashboard." />
      )}
      <AnimatePresence initial={false}>
        {alerts.map((a) => (
          <motion.div
            key={a.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={SPRING}
          >
            <AlertItem siteId={siteId} alert={a} canEdit={canEdit} />
          </motion.div>
        ))}
      </AnimatePresence>
      {canEdit && <AddAlertRow siteId={siteId} urlChannels={urlChannels} />}
    </>
  );
}

/** One alert: its kind and rule, where it goes and when it last went, with Remove in the "⋯" menu. */
function AlertItem({ siteId, alert: a, canEdit }: { siteId: string; alert: AlertRow; canEdit: boolean }) {
  const [state, remove] = useActionState<AlertFormState, FormData>(removeAlert, {});
  const label = `${KINDS[a.kind].label} alert`;
  return (
    <SettingsRow
      icon={<RowTile>{KINDS[a.kind].icon}</RowTile>}
      title={
        <>
          {KINDS[a.kind].label}
          <span className="text-muted"> · {a.rule}</span>
        </>
      }
      hint={
        state.error ? (
          <span className="text-critical">{state.error}</span>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 [&>svg]:size-3 [&>svg]:shrink-0">
            {CHANNELS[a.channel].icon}
            <span className="truncate">{a.destination}</span>
            <span aria-hidden>·</span>
            <span className="shrink-0">{a.lastFiredAt ? `Last sent ${a.lastFiredAt}` : "Not sent yet"}</span>
          </span>
        )
      }
      compact
      control={
        canEdit && (
          <RemoveMenu label={`More actions for this ${label.toLowerCase()}`} itemLabel="Remove alert" action={remove} title="Remove this alert?" subject={label} description="You stop getting this alert. You can set it up again any time.">
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="id" value={a.id} />
          </RemoveMenu>
        )
      }
    />
  );
}

/** The last row: opens the form for a new alert. It folds away once added, unless a webhook's secret has to be shown. */
function AddAlertRow({ siteId, urlChannels }: { siteId: string; urlChannels: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AlertKind>("spike");
  const [channel, setChannel] = useState<AlertChannel>("email");
  const [threshold, setThreshold] = useState("");
  const [target, setTarget] = useState("");
  const [state, add, adding] = useActionState<AlertFormState, FormData>(addAlert, {});
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!state.added) return;
    setThreshold("");
    setTarget("");
    if (!state.signingSecret) setOpen(false);
  }, [state.added, state.signingSecret]);

  const needsUrl = channel !== "email";
  const ready = threshold.trim() !== "" && (!needsUrl || target.trim() !== "");
  const channelKeys = (Object.keys(CHANNELS) as AlertChannel[]).filter((c) => c === "email" || urlChannels);

  return (
    <DisclosureRow
      icon={<RowTile><PlusIcon width={16} height={16} /></RowTile>}
      title="Add an alert"
      hint="A spike or a drop, sent by email, Slack or webhook"
      label="Add alert"
      open={open}
      onOpenChange={setOpen}
    >
        <form action={add} className="space-y-4">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="channel" value={channel} />
          <Segmented label="Kind of alert" items={(Object.keys(KINDS) as AlertKind[]).map((k) => ({ key: k, label: KINDS[k].label, icon: KINDS[k].icon }))} value={kind} onChange={(k) => setKind(k as AlertKind)} />

          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">{kind === "spike" ? "When" : "When fewer than"}</span>
            <input
              name="threshold"
              inputMode="numeric"
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder={kind === "spike" ? "500" : "50"}
              aria-label="Number of visitors"
              className="field w-28 text-center font-medium tabular-nums"
              autoComplete="off"
            />
            <span className="text-muted">{kind === "spike" ? "or more visitors arrive within 30 minutes" : "visitors come in 24 hours"}</span>
          </label>
          <AnimatePresence initial={false} mode="wait">
            <motion.p
              key={kind}
              initial={reduce ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              transition={{ duration: 0.18 }}
              className="text-xs leading-relaxed text-muted"
            >
              {kind === "spike"
                ? "Catches a launch, a mention or a post going viral while it is happening. At most one alert every 12 hours."
                : "Catches a broken tracking script or a site that went down. Only fires after a day at or above the number, so a quiet new site stays silent."}
            </motion.p>
          </AnimatePresence>

          <div className="space-y-2">
            <Segmented label="Send to" items={channelKeys.map((c) => ({ key: c, label: CHANNELS[c].label, icon: CHANNELS[c].icon }))} value={channel} onChange={(c) => setChannel(c as AlertChannel)} />
            <AnimatePresence initial={false}>
              {needsUrl && (
                <motion.div
                  key="url"
                  initial={reduce ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={SPRING}
                  className="overflow-hidden"
                >
                  <input
                    name="target"
                    type="url"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder={CHANNELS[channel].placeholder}
                    aria-label={`${CHANNELS[channel].label} URL`}
                    className="field mt-1 w-full font-mono text-sm"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <p className="text-xs text-muted">{CHANNELS[channel].hint}</p>
            {!urlChannels && <p className="text-xs text-muted">Slack and webhook alerts appear here once this server has LOGBEAM_SECRETS_KEY set.</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={adding || !ready} className="btn btn-primary btn-sm">
              {adding ? "Adding…" : "Add alert"}
            </button>
            {state.error && (
              <p role="alert" className="text-sm text-critical">
                {state.error}
              </p>
            )}
          </div>
        </form>

      <AnimatePresence initial={false}>
        {state.signingSecret && (
          <motion.div key={state.added} initial={reduce ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <Notice tone="good" title="Webhook added.">
              Check each request with this signing secret: the <code className="text-ink">x-logbeam-signature</code> header carries <code className="text-ink">t=</code> and an HMAC-SHA256 of <code className="text-ink">t.body</code>, like Stripe. It is shown only this once.
              <span className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-surface-1 px-2 py-1 font-mono text-xs text-ink ring-1 ring-line">{state.signingSecret}</code>
                <CopyButton text={state.signingSecret} />
              </span>
            </Notice>
          </motion.div>
        )}
      </AnimatePresence>

    </DisclosureRow>
  );
}
