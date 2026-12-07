import type { UsageAlert, UsageAlertNotifier } from "@logbeam/billing";
import { renderEmail, type Mailer } from "@logbeam/mailer";
import { emailLogo } from "./brand/files";

export interface UsageEmailDeps {
  mailer: Mailer;
  /** A function is resolved per email, like the auth emails. */
  baseUrl: string | (() => string);
  replyTo?: string;
  /** Owners and admins of the workspace. */
  recipients(workspaceId: string): Promise<string[]>;
}

const num = (n: number) => n.toLocaleString("en-US");
const month = (d: Date) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(d);
const dayOf = (d: Date) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(d);

/** The 80% and 100% quota emails, one per owner or admin of the workspace. */
export function createUsageAlertNotifier(deps: UsageEmailDeps): UsageAlertNotifier {
  return {
    async send(alert: UsageAlert) {
      const to = await deps.recipients(alert.workspaceId);
      if (to.length === 0) throw new Error(`usage alert for ${alert.workspaceId}: no recipients`);
      const base = typeof deps.baseUrl === "function" ? deps.baseUrl() : deps.baseUrl;
      const { used, limit, hardCap } = alert.usage;
      const name = month(alert.period.start);
      const reset = dayOf(alert.period.end);
      const reached = alert.threshold === 100;
      const body = renderEmail({
        heading: reached ? "You have reached your monthly event limit" : `You have used ${alert.threshold}% of your monthly events`,
        paragraphs: [
          `Your sites have sent ${num(used)} of the ${num(limit)} events in the ${alert.plan.name} plan this month.`,
          reached
            ? `Nothing is lost yet: LogBeam keeps collecting up to ${num(hardCap)} events. Past that, new events are dropped until the count resets on ${reset}, unless you move to a bigger plan.`
            : `LogBeam keeps collecting past the limit, up to ${num(hardCap)} events. Past that, new events are dropped until the count resets on ${reset}.`,
        ],
        action: { label: reached ? "Upgrade your plan" : "See plans", url: `${base}/billing` },
        footnote: "You get this email at most once per level each month. Usage resets at the start of every month (UTC).",
        logo: emailLogo(base),
      });
      const subject = reached ? `You have reached your LogBeam event limit for ${name}` : `You have used ${alert.threshold}% of your LogBeam events for ${name}`;
      const periodKey = alert.period.start.toISOString().slice(0, 7);
      for (const email of to) {
        const r = await deps.mailer.send({
          to: email,
          subject,
          category: "usage_alert",
          idempotencyKey: `usage-alert/${alert.workspaceId}/${periodKey}/${alert.threshold}/${email}`,
          ...(deps.replyTo ? { replyTo: deps.replyTo } : {}),
          ...body,
        });
        if (!r.ok) throw new Error(`usage alert email not sent (${r.error}): ${r.message}`);
      }
    },
  };
}
