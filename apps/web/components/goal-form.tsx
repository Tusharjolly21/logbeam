"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createGoal, type GoalFormState } from "@/app/dashboard/[siteId]/goals/actions";

const field = "field";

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
      <fieldset>
        <legend className="sr-only">Goal type</legend>
        <div className="segmented">
          {(["page", "event"] as const).map((k) => (
            <label
              key={k}
              className="cursor-pointer rounded-[0.55rem] px-3 py-1.5 text-[0.8125rem] font-medium text-muted transition-colors hover:text-ink has-[:checked]:bg-surface-1 has-[:checked]:text-ink has-[:checked]:shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(18,21,43,0.08)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "page" ? "Page visit" : "Custom event"}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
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
        <button type="submit" disabled={pending} className="btn btn-primary">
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
