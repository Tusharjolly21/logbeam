"use client";

import { ConfirmDelete } from "./confirm-dialog";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef } from "react";
import { createSegment, deleteSegment, type SegmentFormState } from "@/app/dashboard/[siteId]/segment-actions";
import { MAX_SEGMENT_NAME } from "@/lib/segments/types";
import { CheckIcon, ChevronDownIcon, LayersIcon, TrashIcon } from "./icons";
import { Menu } from "./menu";

export interface SegmentView {
  id: string;
  name: string;
  /** "Page contains “blog” · Country is not India". */
  summary: string;
  /** The report with exactly this segment's filters. */
  href: string;
  /** The page shows exactly these filters now. */
  active: boolean;
}

/**
 * Saved segments: named sets of filters anyone in the workspace can apply with one click. Owners,
 * admins and members can save the page's filters as a new one, and delete them; viewers apply them.
 * `filtersQuery` is the page's filters as a query string, or null when there are none.
 */
export function SegmentMenu({ siteId, segments, filtersQuery, canEdit }: { siteId: string; segments: SegmentView[]; filtersQuery: string | null; canEdit: boolean }) {
  const [state, action, pending] = useActionState<SegmentFormState, FormData>(createSegment, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (state.saved) form.current?.reset();
  }, [state.saved]);

  const active = segments.find((s) => s.active);
  const canSave = canEdit && filtersQuery !== null && !active;
  if (segments.length === 0 && !canEdit) return null;
  return (
    <Menu
      label={active ? `Segment: ${active.name}` : "Segments"}
      summaryClassName={`chip gap-1.5 transition-colors hover:border-line-strong group-open:border-line-strong ${active ? "!border-accent/40 !bg-accent/10 text-accent" : "text-muted hover:text-ink"}`}
      summary={
        <>
          <LayersIcon width={13} height={13} aria-hidden />
          <span className="max-w-48 truncate">{active ? active.name : "Segments"}</span>
          {!active && segments.length > 0 && <span className="tabular text-xs">{segments.length}</span>}
          <ChevronDownIcon width={12} height={12} aria-hidden className="transition-transform group-open:rotate-180" />
        </>
      }
      panelClassName="left-0 mt-2 w-80 card p-1.5 !shadow-[var(--shadow-pop)] max-sm:fixed max-sm:inset-x-4 max-sm:w-auto"
    >
      {segments.length === 0 ? (
        <p className="px-3 py-2.5 text-sm text-muted">No saved segments yet. Add filters, then save them here to reuse with one click.</p>
      ) : (
        <ul className="max-h-72 overflow-auto">
          {segments.map((s) => (
            <li key={s.id} className="group/row flex items-center gap-1 rounded-lg transition-colors hover:bg-surface-0 aria-[current]:bg-accent/10" aria-current={s.active || undefined}>
              <Link href={s.href} scroll={false} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-sm">
                <LayersIcon width={14} height={14} aria-hidden className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="block truncate text-xs text-muted" title={s.summary}>
                    {s.summary}
                  </span>
                </span>
                {s.active && <CheckIcon className="shrink-0 text-accent" aria-label="Applied" />}
              </Link>
              {canEdit && (
                <span className="pr-1.5">
                  <ConfirmDelete
                    action={deleteSegment}
                    title="Delete this segment?"
                    subject={s.name}
                    description="The saved filters go away. Your data stays, and you can save the same filters again."
                    confirmLabel="Delete segment"
                    trigger={
                      <button
                        aria-label={`Delete segment ${s.name}`}
                        title="Delete segment"
                        className="rounded-md p-1.5 text-muted opacity-60 transition hover:bg-surface-1 hover:text-critical group-hover/row:opacity-100"
                      >
                        <TrashIcon width={14} height={14} aria-hidden />
                      </button>
                    }
                  >
                    <input type="hidden" name="siteId" value={siteId} />
                    <input type="hidden" name="id" value={s.id} />
                  </ConfirmDelete>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canSave && (
        <form ref={form} action={action} className="mt-1 space-y-2 border-t border-line px-1.5 pb-1 pt-2.5">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="filters" value={filtersQuery ?? ""} />
          <label htmlFor={`${id}-name`} className="block px-1.5 text-xs font-medium text-muted">
            Save these filters as a segment
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-name`}
              name="name"
              required
              maxLength={MAX_SEGMENT_NAME}
              autoComplete="off"
              placeholder="Blog readers"
              aria-invalid={state.error ? true : undefined}
              aria-describedby={state.error ? `${id}-error` : undefined}
              className="field min-w-0 flex-1 !py-1.5 !text-sm"
            />
            <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
          {state.error && (
            <p id={`${id}-error`} role="alert" className="px-1.5 text-xs text-critical">
              {state.error}
            </p>
          )}
        </form>
      )}
    </Menu>
  );
}
