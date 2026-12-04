import Link from "next/link";
import { workspaceBilling } from "@/lib/billing";
import { billingNotice, type Tone } from "@/lib/billing-view";

const TONE: Record<Tone, string> = {
  info: "border-accent/30 bg-accent/5",
  warning: "border-warning/40 bg-warning/10",
  critical: "border-critical/40 bg-critical/10",
};

/** Billing notice for the workspace (trial ending, near or over the limit, paused). Renders nothing when all is well or on self-hosted builds. */
export async function UsageBanner({ workspaceId }: { workspaceId: string }) {
  let status: Awaited<ReturnType<typeof workspaceBilling>>;
  try {
    status = await workspaceBilling(workspaceId);
  } catch (e) {
    // A billing outage must not take the analytics dashboard down with it.
    console.error("[billing] status failed", e);
    return null;
  }
  const notice = status && billingNotice(status, new Date());
  if (!notice) return null;
  return (
    <div role={notice.tone === "critical" ? "alert" : "status"} className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${TONE[notice.tone]}`}>
      <div>
        <p className="font-medium">{notice.title}</p>
        <p className="text-muted">{notice.body}</p>
      </div>
      <Link href="/billing" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90">
        {notice.tone === "info" ? "View plans" : "Upgrade"}
      </Link>
    </div>
  );
}
