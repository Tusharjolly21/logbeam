import type { PlanKind, PlanState } from "@/lib/admin/accounts";
import { StatusPill, type StatusTone } from "../settings/settings-ui";

export const PLAN_TONE: Record<PlanKind, StatusTone> = {
  paying: "good",
  trial: "busy",
  free: "good",
  failing: "bad",
  cancelling: "waiting",
  ended: "off",
  none: "off",
};

/** The plan as a coloured pill, with the next date that matters under it. */
export function PlanPill({
  plan,
  align = "start",
}: {
  plan: PlanState;
  align?: "start" | "end";
}) {
  return (
    <span
      className={`flex flex-col gap-1 ${align === "end" ? "items-end" : "items-start"}`}
    >
      <StatusPill tone={PLAN_TONE[plan.kind]}>{plan.label}</StatusPill>
      {plan.detail && (
        <span className="whitespace-nowrap px-1 text-xs text-muted">
          {plan.detail}
        </span>
      )}
    </span>
  );
}
