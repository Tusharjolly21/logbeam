"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { TrashIcon } from "./icons";

/**
 * A delete (or remove, revoke…) that asks first. `trigger` is the button shown on the page; it
 * opens a dialog naming what goes, what is lost, with Cancel and a red confirm button. Confirming
 * submits a form to `action` (a server action, or the action from useActionState) carrying
 * `children`, usually hidden inputs. With `typeToConfirm`, the confirm button stays off until that
 * text is typed; the typed text is sent as the `confirm` field.
 */
export function ConfirmDelete({
  trigger,
  action,
  title,
  subject,
  children,
  description,
  confirmLabel = "Delete",
  pendingLabel = "Deleting…",
  typeToConfirm,
  icon = <TrashIcon />,
}: {
  trigger: ReactElement;
  action: (formData: FormData) => void | Promise<void>;
  /** The question, e.g. "Delete this goal?". */
  title: string;
  /** The name of what goes, shown in bold under the title. */
  subject?: string;
  /** Hidden inputs the action needs. */
  children?: ReactNode;
  /** One plain sentence on what is lost and what stays. */
  description: ReactNode;
  confirmLabel?: string;
  pendingLabel?: string;
  typeToConfirm?: string;
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  }, []);
  // The trigger is wrapped rather than cloned: a trigger written in a server component reaches this client component
  // as a lazy element while the page is first rendered on the server, so a clone would differ between the server's
  // HTML and the browser's first render (a hydration error). Its attributes are set once it is on the page instead.
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = wrap.current?.querySelector("button, a");
    if (el instanceof HTMLButtonElement) el.type = "button";
    el?.setAttribute("aria-haspopup", "dialog");
  }, []);
  return (
    <>
      <span
        ref={wrap}
        className="contents"
        onClickCapture={(e) => {
          const el = (e.target as HTMLElement).closest("button, a");
          if (!el || !wrap.current?.contains(el)) return;
          e.preventDefault();
          opener.current = el as HTMLElement;
          setOpen(true);
        }}
      >
        {trigger}
      </span>
      <ConfirmDialog open={open} onClose={close} title={title} subject={subject} description={description} icon={icon} typeToConfirm={typeToConfirm}>
        {(typed) => (
          <form action={action} className="contents">
            {children}
            {typeToConfirm !== undefined && <input type="hidden" name="confirm" value={typed} />}
            <DialogButtons onCancel={close} confirmLabel={confirmLabel} pendingLabel={pendingLabel} ready={typeToConfirm === undefined || matches(typed, typeToConfirm)} onDone={close} />
          </form>
        )}
      </ConfirmDialog>
    </>
  );
}

/** Typed text matches when equal apart from surrounding spaces. */
export function matches(typed: string, wanted: string): boolean {
  return typed.trim() !== "" && typed.trim() === wanted.trim();
}

function DialogButtons({ onCancel, confirmLabel, pendingLabel, ready, onDone }: { onCancel: () => void; confirmLabel: string; pendingLabel: string; ready: boolean; onDone: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  // Close once the action has finished: the page has updated, or it shows the action's error.
  useEffect(() => {
    if (was.current && !pending) onDone();
    was.current = pending;
  }, [pending, onDone]);
  return <DialogActions onCancel={onCancel} confirmLabel={confirmLabel} pendingLabel={pendingLabel} busy={pending} disabled={!ready} />;
}

/**
 * Cancel and the red confirm button. Inside a form the confirm button submits it; otherwise pass
 * `onConfirm`.
 */
export function DialogActions({
  onCancel,
  onConfirm,
  confirmLabel,
  pendingLabel = "Working…",
  busy = false,
  disabled = false,
}: {
  onCancel: () => void;
  onConfirm?: () => void;
  confirmLabel: string;
  pendingLabel?: string;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" onClick={onCancel} disabled={busy} className="btn" data-autofocus="cancel">
        Cancel
      </button>
      <button type={onConfirm ? "button" : "submit"} onClick={onConfirm} disabled={disabled || busy} className="btn btn-destructive">
        {busy && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        {busy ? pendingLabel : confirmLabel}
      </button>
    </div>
  );
}

/**
 * The dialog itself: a raised card over a blurred backdrop, springing in. Focus starts on Cancel
 * (or the text field when typing is asked for), Tab stays inside, Escape and a click outside
 * cancel, and the page behind does not scroll.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  subject,
  description,
  icon,
  typeToConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subject?: string;
  description: ReactNode;
  icon: ReactNode;
  typeToConfirm?: string;
  children: (typed: string) => ReactNode;
}) {
  const reduce = useReducedMotion();
  const [typed, setTyped] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const fieldId = useId();

  useEffect(() => {
    if (!open) return;
    setTyped("");
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const id = requestAnimationFrame(() => {
      const first = panel.current?.querySelector<HTMLElement>(typeToConfirm !== undefined ? "input[data-confirm-field]" : "[data-autofocus]");
      first?.focus();
    });
    return () => {
      cancelAnimationFrame(id);
      html.style.overflow = before;
    };
  }, [open, typeToConfirm]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not([type=hidden]):not(:disabled), a[href]")];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items.at(-1)!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center" onKeyDown={onKeyDown}>
          <motion.div
            aria-hidden
            onClick={onClose}
            className="absolute inset-0 bg-black/30 backdrop-blur-[6px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.18 }}
          />
          <motion.div
            ref={panel}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            className="card relative w-full max-w-[26rem] p-6 !shadow-[var(--shadow-pop)]"
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.14 } }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 32, mass: 0.8 }}
          >
            <div className="confirm-icon">{icon}</div>
            <h2 id={titleId} className="mt-4 font-display text-[1.0625rem] font-semibold tracking-tight">
              {title}
            </h2>
            {subject && <p className="mt-1 truncate text-sm font-medium text-ink">{subject}</p>}
            <div id={bodyId} className="mt-2 text-sm leading-relaxed text-muted">
              {description}
            </div>
            {typeToConfirm !== undefined && (
              <label htmlFor={fieldId} className="mt-5 block">
                <span className="text-xs text-muted">
                  Type <span className="font-medium text-ink">{typeToConfirm}</span> to confirm
                </span>
                <input
                  id={fieldId}
                  data-confirm-field
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="field mt-1.5 w-full"
                />
              </label>
            )}
            {children(typed)}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
