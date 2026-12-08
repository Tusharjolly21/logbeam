"use client";

import { useActionState } from "react";
import { undoImport, type UndoImportState } from "./actions";

/** "Remove" behind a confirmation, because the imported data is deleted for good. `events` names it ("120 events", "30 days"). */
export function UndoImportForm({ siteId, importId, events }: { siteId: string; importId: string; events: string }) {
  const [state, action, pending] = useActionState<UndoImportState, FormData>(undoImport, {});
  return (
    <details className="group flex flex-col items-end">
      <summary className="btn btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden">Remove</summary>
      <form action={action} className="mt-2 flex max-w-xs flex-col items-end gap-2 text-right">
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="importId" value={importId} />
        <p className="text-xs leading-relaxed text-muted">Deletes the {events} this import added. What LogBeam collected itself stays.</p>
        <button type="submit" disabled={pending} className="btn btn-sm btn-danger">
          {pending ? "Removing…" : "Remove imported data"}
        </button>
        {state.error && (
          <p role="alert" className="text-xs text-critical">
            {state.error}
          </p>
        )}
      </form>
    </details>
  );
}
