"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createFunnel, type FunnelFormState } from "@/app/dashboard/[siteId]/funnels/actions";
import { ClockIcon } from "@/components/icons";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { DEFAULT_WINDOW_DAYS, WINDOW_CHOICES, windowLabel } from "@/lib/funnels/types";
import { Select } from "./select";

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
            <Select
              name="step"
              required
              defaultValue={goals[i]?.id ?? ""}
              aria-label={`Step ${i + 1}`}
              placeholder="Choose a goal"
              options={[{ value: "", label: "Choose a goal", disabled: true }, ...goals.map((g) => ({ value: g.id, label: g.name }))]}
              className="min-w-0 flex-1"
            />
          </li>
        ))}
      </ol>
      <label className="block">
        <span className="text-sm font-medium">Time to finish</span>
        <Select name="window" aria-label="Time to finish" icon={<ClockIcon />} defaultValue={String(DEFAULT_WINDOW_DAYS)} options={WINDOW_CHOICES.map((d) => ({ value: String(d), label: windowLabel(d) }))} className="mt-1.5 w-full" />
        <span className="mt-1 block text-xs text-muted">How long someone has to get from the first step to the last. Longer than a day needs Product mode, which recognises returning visitors.</span>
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
