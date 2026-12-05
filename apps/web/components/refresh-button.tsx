"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Re-runs the page's server queries without losing the selected range or tabs. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      onClick={() => start(() => router.refresh())}
      disabled={pending}
      aria-label="Refresh data"
      title="Refresh data"
      className="rounded-md border border-line bg-surface-1 px-2.5 py-1.5 text-sm text-muted hover:text-ink disabled:opacity-60"
    >
      <span aria-hidden className={`inline-block ${pending ? "animate-spin" : ""}`}>
        ↻
      </span>
    </button>
  );
}
