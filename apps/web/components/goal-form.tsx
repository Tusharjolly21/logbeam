"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createGoal, type GoalFormState } from "@/app/dashboard/[siteId]/goals/actions";

const field = "rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";

/** Add a page or custom event goal. Errors come back from the server action. */
export function GoalForm({ siteId }: { siteId: string }) {
  const [state, action, pending] = useActionState<GoalFormState, FormData>(createGoal, {});
  const [kind, setKind] = useState<"page" | "event">("page");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) form.current?.reset();
  }, [state.saved]);

  return (
    <form ref={form} action={action} className="space-y-3">
      <input type="hidden" name="siteId" value={siteId} />
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Goal type</legend>
        {(["page", "event"] as const).map((k) => (
          <label key={k} className="flex items-center gap-1.5">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {k === "page" ? "Page visit" : "Custom event"}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="sr-only">{kind === "page" ? "Page path" : "Event name"}</span>
          <input
            name="match"
            required
            placeholder={kind === "page" ? "/pricing or /blog/*" : "signup"}
            className={`w-full ${field}`}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <label className="block">
          <span className="sr-only">Display name (optional)</span>
          <input name="name" placeholder="Name (optional)" maxLength={80} className={`w-full ${field}`} autoComplete="off" />
        </label>
        <button type="submit" disabled={pending} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          Add goal
        </button>
      </div>
      <p className="text-xs text-muted">
        {kind === "page"
          ? "* matches one path segment (/blog/* matches /blog/a), ** matches any depth (/docs/** matches /docs/a/b)."
          : "The exact name you pass to track(), for example track(\"signup\")."}
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
