"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createGoal, type GoalFormState } from "@/app/dashboard/[siteId]/goals/actions";
import { Segmented } from "./segmented";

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
        <input type="hidden" name="kind" value={kind} />
        <Segmented
          label="Goal type"
          items={[
            { key: "page", label: "Page visit" },
            { key: "event", label: "Custom event" },
          ]}
          value={kind}
          onChange={(k) => setKind(k as typeof kind)}
        />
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
