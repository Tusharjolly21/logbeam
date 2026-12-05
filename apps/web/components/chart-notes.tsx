"use client";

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
    <details className="group border-t border-line px-5 py-3" open={notes.length > 0 && undefined}>
      <summary className="cursor-pointer list-none text-xs font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="inline-block w-3 transition-transform group-open:rotate-90">›</span> Notes{notes.length > 0 ? ` (${notes.length})` : ""}
      </summary>
      {notes.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <time dateTime={n.day} className="mr-2 text-xs text-muted">
                  {dayLabel(n.day)}
                </time>
                {n.text}
              </span>
              {canEdit && (
                <form action={deleteNote}>
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="id" value={n.id} />
                  <button type="submit" aria-label={`Delete note: ${n.text}`} className="text-xs text-muted hover:text-critical">
                    Delete
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form ref={form} action={action} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="siteId" value={siteId} />
          <label className="block">
            <span className="text-xs text-muted">Day (UTC)</span>
            <input type="date" name="day" required defaultValue={today} className="mt-1 block rounded-md border border-line bg-surface-1 px-2 py-1.5 text-sm outline-none focus:border-accent" />
          </label>
          <label className="block min-w-56 flex-1">
            <span className="text-xs text-muted">What happened</span>
            <input name="text" required maxLength={MAX_NOTE_LENGTH} autoComplete="off" placeholder="Launched on Product Hunt" className="mt-1 block w-full rounded-md border border-line bg-surface-1 px-3 py-1.5 text-sm outline-none focus:border-accent" />
          </label>
          <button type="submit" disabled={pending} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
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
