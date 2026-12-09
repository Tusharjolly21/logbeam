"use client";

import { useActionState } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { undoImport, type UndoImportState } from "./actions";

/** "Remove" behind a confirmation dialog, because the imported data is deleted for good. `events` names it ("120 events", "30 days"). */
export function UndoImportForm({ siteId, importId, events }: { siteId: string; importId: string; events: string }) {
  const [state, action, pending] = useActionState<UndoImportState, FormData>(undoImport, {});
  return (
    <div className="flex flex-col items-end gap-1.5">
      <ConfirmDelete
        action={action}
        title="Remove this import?"
        subject={events}
        description="Everything this import added is deleted for good. What LogBeam collected itself stays."
        confirmLabel="Remove imported data"
        pendingLabel="Removing…"
        trigger={
          <button disabled={pending} className="btn btn-sm">
            {pending ? "Removing…" : "Remove"}
          </button>
        }
      >
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="importId" value={importId} />
      </ConfirmDelete>
      {state.error && (
        <p role="alert" className="text-xs text-critical">
          {state.error}
        </p>
      )}
    </div>
  );
}
