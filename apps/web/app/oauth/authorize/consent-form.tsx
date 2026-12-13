"use client";

import { useActionState } from "react";
import { decide, type DecideState } from "./actions";

interface Props {
  params: Record<string, string | undefined>;
  sites: { id: string; name: string; domain: string }[];
  /** What the app asked for. */
  requested: "read" | "write";
  canWrite: boolean;
  appName: string;
  /** LogBeam can't vouch for the app and the code goes to a website: tick no sites and offer read only. */
  careful: boolean;
}

/** Pick websites and access, then Allow or Cancel. The request itself travels in hidden fields. */
export function ConsentForm({ params, sites, requested, canWrite, appName, careful }: Props) {
  const [state, action, pending] = useActionState<DecideState, FormData>(decide, {});
  const defaultAccess = requested === "write" && canWrite && !careful ? "write" : "read";
  return (
    <form action={action} className="space-y-5">
      {Object.entries(params).map(([k, v]) => (v === undefined ? null : <input key={k} type="hidden" name={k} value={v} />))}

      <fieldset>
        <legend className="text-sm font-medium">Websites it can see</legend>
        <div className="mt-2 space-y-1.5">
          {sites.map((s) => (
            <label key={s.id} className="inset flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
              <input type="checkbox" name="site" value={s.id} defaultChecked={!careful} className="size-4 accent-[var(--accent)]" />
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <span className="truncate text-xs text-muted">{s.domain}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">What it can do</legend>
        <div className="mt-2 space-y-1.5">
          <label className="inset flex cursor-pointer items-start gap-3 px-3 py-2 text-sm">
            <input type="radio" name="access" value="read" defaultChecked={defaultAccess === "read"} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              <span className="block font-medium">Read analytics</span>
              <span className="block text-xs text-muted">Traffic, sources, pages, goals, funnels, revenue and notes.</span>
            </span>
          </label>
          <label className={`inset flex items-start gap-3 px-3 py-2 text-sm ${canWrite ? "cursor-pointer" : "opacity-60"}`}>
            <input type="radio" name="access" value="write" defaultChecked={defaultAccess === "write"} disabled={!canWrite} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              <span className="block font-medium">Read, and add goals, funnels and notes</span>
              <span className="block text-xs text-muted">{canWrite ? "It can never change or delete anything." : "Only owners and admins can give this."}</span>
            </span>
          </label>
        </div>
      </fieldset>

      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" name="decision" value="allow" disabled={pending} className="btn btn-primary flex-1">
          {pending ? "Connecting…" : `Allow ${appName}`}
        </button>
        <button type="submit" name="decision" value="deny" disabled={pending} className="btn">
          Cancel
        </button>
      </div>
    </form>
  );
}
