"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshIcon } from "./icons";

/** Re-runs the page's server queries without losing the selected range or tabs. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" onClick={() => start(() => router.refresh())} disabled={pending} aria-label="Refresh data" title="Refresh data" className="btn size-9 !px-0 text-muted">
      <RefreshIcon className={pending ? "animate-spin" : ""} />
    </button>
  );
}
