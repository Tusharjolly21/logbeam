"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createFunnel, type FunnelFormState } from "@/app/dashboard/[siteId]/funnels/actions";
import { ClockIcon } from "@/components/icons";
import { IconField } from "@/components/icon-field";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { DEFAULT_WINDOW_DAYS, WINDOW_CHOICES, windowLabel } from "@/lib/funnels/types";

const field = "field";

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
        <input name="name" required maxLength={80} placeholder="Pricing to signup" className={`mt-1.5 ${field}`} autoComplete="off" />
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
      <label className="block">
        <span className="text-sm font-medium">Time to finish</span>
        <IconField icon={<ClockIcon />}>
          <select name="window" defaultValue={DEFAULT_WINDOW_DAYS} className={field}>
            {WINDOW_CHOICES.map((d) => (
              <option key={d} value={d}>
                {windowLabel(d)}
              </option>
            ))}
          </select>
        </IconField>
        <span className="mt-1 block text-xs text-muted">How long a visitor has from step 1 to the last step. More than a day only works on Product mode sites, where visitors keep one id.</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setCount((c) => Math.min(maxSteps, c + 1))} disabled={count >= maxSteps} className="btn btn-sm">
          Add step
        </button>
        <button type="button" onClick={() => setCount((c) => Math.max(minSteps, c - 1))} disabled={count <= minSteps} className="btn btn-sm">
          Remove step
        </button>
        <button type="submit" disabled={pending} className="btn btn-primary ml-auto">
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
