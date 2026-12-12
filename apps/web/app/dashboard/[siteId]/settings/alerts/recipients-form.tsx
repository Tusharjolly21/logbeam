"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { MailIcon, PeopleIcon, PlusIcon, RefreshIcon, TrashIcon } from "@/components/icons";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { MENU_DANGER, MENU_ITEM, MenuRule, RowMenu } from "@/components/settings/row-menu";
import { RowTile, SettingsRow, StatusPill, type StatusTone } from "@/components/settings/settings-ui";
import type { RecipientState } from "@/lib/alert-emails/types";
import type { RecipientRow } from "@/lib/alert-emails/view";
import { addRecipient, removeRecipient, resendRecipient, type RecipientFormState } from "./actions";

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;
const TONE: Record<RecipientState, StatusTone> = { waiting: "waiting", expired: "bad", active: "good", stopped: "off" };
const STATE_TEXT: Record<RecipientState, string> = { waiting: "text-warning", expired: "text-critical", active: "text-good", stopped: "text-muted" };

/**
 * The rows of the "Who gets alert emails" tray: the owners and admins (always), each extra address with its state and
 * a "⋯" menu, then a row that opens the add form.
 */
export function RecipientRows({
  siteId,
  admins,
  recipients,
  full,
  slots,
  canEdit,
}: {
  siteId: string;
  /** How many owners and admins the workspace has. */
  admins: number;
  recipients: RecipientRow[];
  full: boolean;
  /** "7 of 10 places left…". */
  slots: string;
  canEdit: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <>
      <SettingsRow
        icon={<RowTile><PeopleIcon width={16} height={16} /></RowTile>}
        title="Owners and admins"
        hint={`${admins} ${admins === 1 ? "person" : "people"} in this workspace. They always get these emails.`}
        compact
        control={<StatusPill tone="good">Always</StatusPill>}
      />
      <AnimatePresence initial={false}>
        {recipients.map((r) => (
          <motion.div
            key={r.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={SPRING}
          >
            <RecipientItem siteId={siteId} row={r} canEdit={canEdit} />
          </motion.div>
        ))}
      </AnimatePresence>
      {canEdit && <AddRecipientRow siteId={siteId} full={full} slots={slots} />}
    </>
  );
}

/** One extra address: its state as a pill, what that means, and "Send link again" and "Remove" in the "⋯" menu. */
function RecipientItem({ siteId, row: r, canEdit }: { siteId: string; row: RecipientRow; canEdit: boolean }) {
  const [resendState, resend, resending] = useActionState<RecipientFormState, FormData>(resendRecipient, {});
  const [removeState, remove] = useActionState<RecipientFormState, FormData>(removeRecipient, {});
  const error = resendState.error ?? removeState.error;
  const waiting = r.state === "waiting" || r.state === "expired";
  return (
    <SettingsRow
      icon={<RowTile><MailIcon width={16} height={16} /></RowTile>}
      title={<span className="block truncate">{r.email}</span>}
      hint={
        error ? (
          <span className="text-critical">{error}</span>
        ) : resendState.notice && !resending ? (
          <span className="text-good">{resendState.notice}</span>
        ) : (
          <>
            {/* A phone has no room for the pill beside the address, so the state leads the line under it. */}
            <span className={`font-medium sm:hidden ${STATE_TEXT[r.state]}`}>{r.status} · </span>
            {r.detail}
          </>
        )
      }
      compact
      control={
        <>
          <span className="max-sm:hidden">
            <StatusPill tone={TONE[r.state]}>{r.status}</StatusPill>
          </span>
          {canEdit && (
            <RowMenu label={`More actions for ${r.email}`}>
              {waiting && (
                <form action={resend}>
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" data-close disabled={!r.canResend || resending} className={`${MENU_ITEM} disabled:cursor-not-allowed disabled:opacity-50`}>
                    <RefreshIcon width={15} height={15} />
                    {r.canResend ? "Send link again" : "Link just sent"}
                  </button>
                </form>
              )}
              {waiting && <MenuRule />}
              <ConfirmDelete
                action={remove}
                title="Remove this address?"
                subject={r.email}
                description="It gets no more alert emails from this site. You can add it again later; they confirm again."
                confirmLabel="Remove address"
                pendingLabel="Removing…"
                trigger={
                  <button type="button" data-close className={MENU_DANGER}>
                    <TrashIcon width={15} height={15} />
                    Remove address
                  </button>
                }
              >
                <input type="hidden" name="siteId" value={siteId} />
                <input type="hidden" name="id" value={r.id} />
              </ConfirmDelete>
            </RowMenu>
          )}
        </>
      }
    />
  );
}

/** The last row: an address field. The new address gets a confirmation email and shows as Waiting. */
function AddRecipientRow({ siteId, full, slots }: { siteId: string; full: boolean; slots: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, add, adding] = useActionState<RecipientFormState, FormData>(addRecipient, {});
  const reduce = useReducedMotion();

  useEffect(() => {
    if (state.added) setEmail("");
  }, [state.added]);

  return (
    <DisclosureRow
      icon={<RowTile><PlusIcon width={16} height={16} /></RowTile>}
      title="Add an email"
      hint={slots}
      label="Add email"
      open={open}
      onOpenChange={setOpen}
    >
      <form action={add} className="space-y-3">
        <input type="hidden" name="siteId" value={siteId} />
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="dev@agency.com"
            aria-label="Email address"
            className="field min-w-0 basis-64 flex-1"
            autoComplete="off"
            spellCheck={false}
            disabled={full}
          />
          <button type="submit" disabled={adding || full || email.trim() === ""} className="btn btn-primary btn-sm">
            {adding ? "Sending…" : "Send confirmation"}
          </button>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          For people outside the workspace, such as your developer or agency. They get an email asking them to confirm, and nothing else until they do. Every alert has a link that stops them.
        </p>
        <AnimatePresence initial={false} mode="wait">
          {(state.error || state.notice) && (
            <motion.p
              key={`${state.error ?? state.notice}${state.added ?? ""}`}
              role={state.error ? "alert" : "status"}
              initial={reduce ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className={`text-sm ${state.error ? "text-critical" : "text-good"}`}
            >
              {state.error ?? state.notice}
            </motion.p>
          )}
        </AnimatePresence>
      </form>
    </DisclosureRow>
  );
}
