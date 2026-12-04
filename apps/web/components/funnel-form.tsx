"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createFunnel, type FunnelFormState } from "@/app/dashboard/[siteId]/funnels/actions";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";

const field = "rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";

export interface GoalOption {
  id: string;
  name: string;
}

/** Name plus 2 to `maxSteps` ordered steps, each picked from the site's goals. */
export function FunnelForm({
  siteId,
  goals,
  maxSteps,
  minSteps,
  basePath,
  params,
}: {
  siteId: string;
  goals: GoalOption[];
  maxSteps: number;
  minSteps: number;
  /** Where to go after saving: basePath with the current params and ?funnel=<new id>. */
  basePath: string;
  params: SearchParams;
}) {
  const [state, action, pending] = useActionState<FunnelFormState, FormData>(createFunnel, {});
  const [count, setCount] = useState(minSteps);
  const router = useRouter();
  useEffect(() => {
    if (state.createdId) router.push(hrefWith(basePath, params, { funnel: state.createdId }), { scroll: false });
    // params is a fresh object each render; only a new funnel id should navigate.
  }, [state.createdId]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="siteId" value={siteId} />
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" required maxLength={80} placeholder="Pricing to signup" className={`mt-1 block w-full ${field}`} autoComplete="off" />
      </label>
      <ol className="space-y-2">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-xs text-muted">Step {i + 1}</span>
            <select name="step" required defaultValue={goals[i]?.id ?? ""} aria-label={`Step ${i + 1}`} className={`min-w-0 flex-1 ${field}`}>
              <option value="" disabled>
                Choose a goal
              </option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setCount((c) => Math.min(maxSteps, c + 1))} disabled={count >= maxSteps} className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink disabled:opacity-50">
          Add step
        </button>
        <button type="button" onClick={() => setCount((c) => Math.max(minSteps, c - 1))} disabled={count <= minSteps} className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink disabled:opacity-50">
          Remove step
        </button>
        <button type="submit" disabled={pending} className="ml-auto rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          Save funnel
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
