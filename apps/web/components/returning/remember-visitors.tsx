"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { turnOnVisitorIds } from "@/app/dashboard/[siteId]/setup-actions";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";

/**
 * One click to start remembering visitors (Product mode), then the one thing left to do: the tag on the site must
 * say data-mode="product", which the Install page's prompt adds. Viewers are told who can do it instead.
 */
export function RememberVisitors({ siteId, canEdit, installHref }: { siteId: string; canEdit: boolean; installHref: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canEdit) return <p className="text-xs text-muted">Someone who can edit this site can turn it on.</p>;
  if (done) {
    return (
      <div role="status" className="flex flex-col items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full border border-good/30 bg-good/10 px-2.5 py-1 text-xs text-good">
          <CheckIcon width={12} height={12} />
          Turned on
        </span>
        <p className="max-w-xs text-xs leading-relaxed text-muted">
          One step left: your tag needs <code className="text-ink">data-mode=&quot;product&quot;</code>. Until it has it, visits are still counted, just not recognised.
        </p>
        <Link href={installHref} className="btn btn-sm">
          Update the tag
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await turnOnVisitorIds(siteId);
            if (r.ok) setDone(true);
            else setError(r.error);
          })
        }
        className="btn btn-sm"
      >
        {pending ? "Turning on…" : "Remember returning visitors"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
