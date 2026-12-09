"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { useActionState, useEffect, useRef } from "react";
import { createNote, deleteNote, type NoteFormState } from "@/app/dashboard/[siteId]/notes-actions";
import { MAX_NOTE_LENGTH } from "@/lib/notes/types";

export interface NoteView {
  id: string;
  day: string;
  text: string;
}

const dayFmt = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dayLabel = (day: string) => dayFmt.format(new Date(`${day}T00:00:00Z`));

/**
 * Notes for the charted period, with a form to add one. Notes appear as markers on the chart, so
 * a spike can be tied to what happened that day. Viewers see the notes but cannot change them.
 */
export function ChartNotes({ siteId, notes, canEdit, today }: { siteId: string; notes: NoteView[]; canEdit: boolean; today: string }) {
  const [state, action, pending] = useActionState<NoteFormState, FormData>(createNote, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) form.current?.reset();
  }, [state.saved]);

  if (notes.length === 0 && !canEdit) return null;
  return (
    <details className="group border-t border-line px-5 py-3.5" open={notes.length > 0 && undefined}>
      <summary className="cursor-pointer list-none text-[0.8125rem] font-medium text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="inline-block w-3 transition-transform group-open:rotate-90">›</span> Notes{notes.length > 0 ? ` (${notes.length})` : ""}
      </summary>
      {notes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <time dateTime={n.day} className="mr-2 text-xs text-muted">
                  {dayLabel(n.day)}
                </time>
                {n.text}
              </span>
              {canEdit && (
                <ConfirmDelete
                  action={deleteNote}
                  title="Delete this note?"
                  subject={n.text}
                  description="The marker on the chart for this day goes away. Nothing else changes."
                  confirmLabel="Delete note"
                  trigger={
                    <button aria-label={`Delete note: ${n.text}`} className="text-xs text-muted hover:text-critical">
                      Delete
                    </button>
                  }
                >
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="id" value={n.id} />
                </ConfirmDelete>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form ref={form} action={action} className="mt-4 flex flex-wrap items-end gap-2.5">
          <input type="hidden" name="siteId" value={siteId} />
          <label className="block">
            <span className="text-xs text-muted">Day</span>
            <input type="date" name="day" required defaultValue={today} className="field mt-1 !w-auto !py-1.5" />
          </label>
          <label className="block min-w-56 flex-1">
            <span className="text-xs text-muted">What happened</span>
            <input name="text" required maxLength={MAX_NOTE_LENGTH} autoComplete="off" placeholder="Launched on Product Hunt" className="field mt-1 !py-1.5" />
          </label>
          <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
            {pending ? "Adding…" : "Add note"}
          </button>
          {state.error && (
            <p role="alert" className="w-full text-sm text-critical">
              {state.error}
            </p>
          )}
        </form>
      )}
    </details>
  );
}
