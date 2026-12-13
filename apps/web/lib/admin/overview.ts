import type { AccountView } from "./accounts";
import type { RevenueRow } from "./revenue";

const DAY = 86_400_000;

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  /** Share of everyone who signed up, 0 to 1. */
  share: number;
}

/**
 * How far sign-ups get: made an account, confirmed their email, added a site, the site is counting (events this
 * month), started a trial or got a plan, and pay. Each step counts the people who reached it, whatever the order.
 */
export function signupFunnel(accounts: readonly AccountView[]): FunnelStep[] {
  const total = accounts.length;
  const steps: [string, string, (a: AccountView) => boolean][] = [
    ["signed_up", "Signed up", () => true],
    ["confirmed", "Confirmed email", (a) => a.confirmed],
    ["site", "Added a site", (a) => a.siteCount > 0],
    ["counting", "Site counting", (a) => (a.eventsThisMonth ?? 0) > 0],
    ["plan", "Started a trial or plan", (a) => a.plan.kind !== "none"],
    ["paying", "Paying", (a) => a.plan.kind === "paying" || a.plan.kind === "cancelling" || a.plan.kind === "failing"],
  ];
  return steps.map(([key, label, test]) => {
    const count = accounts.filter(test).length;
    return { key, label, count, share: total ? count / total : 0 };
  });
}

export type AttentionTone = "bad" | "waiting" | "busy";

export interface AttentionItem {
  key: string;
  tone: AttentionTone;
  title: string;
  detail: string;
  href: string;
}

/**
 * What is worth a look today, most urgent first. Empty when all is calm. Each item names how many and links to the
 * list that shows them.
 */
export function attention(accounts: readonly AccountView[], revenue: readonly RevenueRow[], now: Date): AttentionItem[] {
  const t = now.getTime();
  const items: AttentionItem[] = [];
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const failing = revenue.filter((r) => r.plan.kind === "failing");
  if (failing.length)
    items.push({ key: "failing", tone: "bad", title: `${plural(failing.length, "payment", "payments")} failing`, detail: failing.map((r) => r.email ?? r.workspaceName).slice(0, 3).join(", "), href: "/admin/revenue" });

  const endingSoon = revenue.filter((r) => r.plan.kind === "trial" && r.dueAt && Date.parse(r.dueAt) <= t + 3 * DAY);
  if (endingSoon.length)
    items.push({ key: "trials", tone: "busy", title: `${plural(endingSoon.length, "trial ends", "trials end")} within 3 days`, detail: "A good moment for a hello before the first charge", href: "/admin/revenue" });

  const cancelling = revenue.filter((r) => r.plan.kind === "cancelling");
  if (cancelling.length)
    items.push({ key: "cancelling", tone: "waiting", title: `${plural(cancelling.length, "plan", "plans")} will not renew`, detail: cancelling.map((r) => r.email ?? r.workspaceName).slice(0, 3).join(", "), href: "/admin/revenue" });

  const stuck = accounts.filter((a) => a.siteCount === 0 && Date.parse(a.joinedAt) < t - DAY && Date.parse(a.joinedAt) > t - 14 * DAY);
  if (stuck.length)
    items.push({ key: "no_site", tone: "waiting", title: `${plural(stuck.length, "new account has", "new accounts have")} no site yet`, detail: "Signed up in the last 2 weeks, more than a day ago", href: "/admin/accounts?show=all&q=" });

  const unconfirmed = accounts.filter((a) => !a.confirmed && Date.parse(a.joinedAt) > t - 7 * DAY);
  if (unconfirmed.length)
    items.push({ key: "unconfirmed", tone: "waiting", title: `${plural(unconfirmed.length, "sign-up has", "sign-ups have")} not confirmed their email`, detail: "From the last 7 days. The email may be in spam", href: "/admin/accounts?show=unconfirmed" });

  const silent = accounts.filter((a) => a.siteCount > 0 && (a.eventsThisMonth ?? 0) === 0 && Date.parse(a.joinedAt) < t - DAY);
  if (silent.length)
    items.push({ key: "silent", tone: "waiting", title: `${plural(silent.length, "account's sites count", "accounts' sites count")} nothing this month`, detail: "They added a site but no visit arrived: the tag may be missing", href: "/admin/accounts" });

  return items;
}
