import Link from "next/link";
import { after } from "next/server";
import { workspaceBilling } from "@/lib/billing";
import { billingNotice, type Tone } from "@/lib/billing-view";
import { usageAlerts } from "@/lib/usage-alerts";

const TONE: Record<Tone, string> = {
  info: "border-accent/25 bg-accent/5",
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
  if (status) {
    const known = status;
    // Sends the 80% or 100% email if one is due. After the response, so the page never waits on email.
    after(() => usageAlerts()?.checkWorkspace(workspaceId, known));
  }
  const notice = status && billingNotice(status, new Date());
  if (!notice) return null;
  return (
    <div role={notice.tone === "critical" ? "alert" : "status"} className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${TONE[notice.tone]}`}>
      <div>
        <p className="font-medium">{notice.title}</p>
        <p className="text-muted">{notice.body}</p>
      </div>
      <Link href="/billing" className="btn btn-primary btn-sm">
        {notice.action ?? (notice.tone === "info" ? "View plans" : "Upgrade")}
      </Link>
    </div>
  );
}
