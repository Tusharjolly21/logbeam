import {
  COMPLIMENTARY_PROVIDER,
  findPlan,
  type PlanCatalog,
} from "@logbeam/billing";
import type { AccountRecord, PlanRecord } from "./types";

const DAY = 86_400_000;

/**
 * Where an account stands with money, in one word the filters use:
 * paying (charged, renews), trial (card on file, not charged yet), free (a plan LogBeam gives), failing (a charge
 * did not go through), cancelling (paid until a date, will not renew), ended (had a plan, has none now), none (never
 * picked a plan).
 */
export type PlanKind =
  | "paying"
  | "trial"
  | "free"
  | "failing"
  | "cancelling"
  | "ended"
  | "none";

export interface PlanState {
  kind: PlanKind;
  /** "1M monthly", "Trial", "No plan". */
  label: string;
  /** The date that matters next, in words: "Ends Dec 20", "Cancels Jan 3". Empty when nothing is coming. */
  detail: string;
}

const dateFmt = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const day = (d: Date) => dateFmt.format(d);

function planName(plan: PlanRecord, catalog: PlanCatalog): string {
  return findPlan(catalog, plan.planId)?.name ?? plan.planId;
}

/** The plan a workspace is on, in plain words, as of `now`. Pure. */
export function planState(
  plan: PlanRecord | null,
  catalog: PlanCatalog,
  now: Date,
): PlanState {
  if (!plan) return { kind: "none", label: "No plan", detail: "" };
  const name = planName(plan, catalog);
  const cadence = plan.interval === "year" ? "yearly" : "monthly";
  if (plan.provider === COMPLIMENTARY_PROVIDER)
    return {
      kind: "free",
      label: `Free · ${name}`,
      detail: "Given by LogBeam",
    };
  const inFuture = (d: Date | null): d is Date =>
    !!d && d.getTime() > now.getTime();
  switch (plan.status) {
    case "trialing":
      return inFuture(plan.trialEndsAt)
        ? {
            kind: "trial",
            label: `Trial · ${name}`,
            detail: `Ends ${day(plan.trialEndsAt)}`,
          }
        : { kind: "ended", label: "Trial ended", detail: "" };
    case "active":
      if (plan.provider && inFuture(plan.trialEndsAt)) {
        return {
          kind: "trial",
          label: `Trial · ${name}`,
          detail: plan.cancelAtPeriodEnd
            ? `Cancelled, ends ${day(plan.trialEndsAt)}`
            : `First charge ${day(plan.trialEndsAt)}`,
        };
      }
      if (plan.cancelAtPeriodEnd)
        return {
          kind: "cancelling",
          label: `${name} ${cadence}`,
          detail: plan.currentPeriodEnd
            ? `Cancels ${day(plan.currentPeriodEnd)}`
            : "Cancelling",
        };
      return {
        kind: "paying",
        label: `${name} ${cadence}`,
        detail: plan.currentPeriodEnd
          ? `Renews ${day(plan.currentPeriodEnd)}`
          : "",
      };
    case "past_due":
      return {
        kind: "failing",
        label: `${name} ${cadence}`,
        detail: "Payment failing, retrying",
      };
    case "on_hold":
      return {
        kind: "failing",
        label: `${name} ${cadence}`,
        detail: "On hold, payment failed",
      };
    case "cancelled":
      return inFuture(plan.currentPeriodEnd)
        ? {
            kind: "cancelling",
            label: `${name} ${cadence}`,
            detail: `Ends ${day(plan.currentPeriodEnd)}`,
          }
        : { kind: "ended", label: "Plan ended", detail: "" };
    case "expired":
      return { kind: "ended", label: "Plan ended", detail: "" };
  }
}

/** The account list filters, in the order of the switch on the page. */
export const ACCOUNT_FILTERS = [
  { key: "all", label: "All" },
  { key: "paying", label: "Paying" },
  { key: "trial", label: "In trial" },
  { key: "none", label: "No plan" },
  { key: "unconfirmed", label: "Email not confirmed" },
] as const;
export type AccountFilter = (typeof ACCOUNT_FILTERS)[number]["key"];

export function parseAccountFilter(value: string | undefined): AccountFilter {
  return ACCOUNT_FILTERS.some((f) => f.key === value)
    ? (value as AccountFilter)
    : "all";
}

/** An account as the page shows it: plain values only, so it can go to the browser and to a CSV file. */
export interface AccountView {
  id: string;
  email: string;
  name: string | null;
  joinedAt: string;
  confirmed: boolean;
  lastSignInAt: string | null;
  workspaceName: string | null;
  role: string | null;
  workspaceCount: number;
  siteDomains: string[];
  siteCount: number;
  plan: PlanState;
  eventsThisMonth: number | null;
  /** The plan's monthly events, when there is a plan in the catalog. */
  eventsLimit: number | null;
}

export function toAccountView(
  r: AccountRecord,
  catalog: PlanCatalog,
  now: Date,
): AccountView {
  const plan = planState(r.plan, catalog, now);
  const limit =
    r.plan && plan.kind !== "ended"
      ? (findPlan(catalog, r.plan.planId)?.monthlyEvents ?? null)
      : null;
  return {
    id: r.userId,
    email: r.email,
    name: r.name?.trim() || null,
    joinedAt: r.createdAt.toISOString(),
    confirmed: r.emailVerifiedAt !== null,
    lastSignInAt: r.lastSignInAt?.toISOString() ?? null,
    workspaceName: r.workspace?.name ?? null,
    role: r.workspace?.role ?? null,
    workspaceCount: r.workspaceCount,
    siteDomains: r.siteDomains,
    siteCount: r.siteCount,
    plan,
    eventsThisMonth: r.eventsThisMonth,
    eventsLimit: limit,
  };
}

/** Accounts that match the search text (email, name, workspace or a site) and the chosen filter. */
export function filterAccounts(
  rows: readonly AccountView[],
  query: string,
  filter: AccountFilter,
): AccountView[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === "unconfirmed" && r.confirmed) return false;
    if (
      filter === "paying" &&
      r.plan.kind !== "paying" &&
      r.plan.kind !== "cancelling" &&
      r.plan.kind !== "failing"
    )
      return false;
    if (filter === "trial" && r.plan.kind !== "trial") return false;
    if (filter === "none" && r.plan.kind !== "none" && r.plan.kind !== "ended")
      return false;
    if (!q) return true;
    return [
      r.email,
      r.name ?? "",
      r.workspaceName ?? "",
      ...r.siteDomains,
    ].some((v) => v.toLowerCase().includes(q));
  });
}

export interface AccountTotals {
  accounts: number;
  /** Joined in the last 7 days, and in the 7 days before that (for the change). */
  newThisWeek: number;
  newLastWeek: number;
  confirmed: number;
  /** Charged and renewing, or paid until a date. Failing payments count: they are still customers. */
  paying: number;
  trial: number;
  /** Signed in during the last 7 days, as far as open sign-ins tell. */
  activeThisWeek: number;
}

/** The headline figures of the accounts page. Pure. */
export function accountTotals(
  rows: readonly AccountView[],
  now: Date,
): AccountTotals {
  const t = now.getTime();
  const within = (iso: string | null, from: number, to: number) => {
    if (!iso) return false;
    const at = Date.parse(iso);
    return at > t - from * DAY && at <= t - to * DAY;
  };
  return {
    accounts: rows.length,
    newThisWeek: rows.filter((r) => within(r.joinedAt, 7, 0)).length,
    newLastWeek: rows.filter((r) => within(r.joinedAt, 14, 7)).length,
    confirmed: rows.filter((r) => r.confirmed).length,
    paying: rows.filter(
      (r) =>
        r.plan.kind === "paying" ||
        r.plan.kind === "cancelling" ||
        r.plan.kind === "failing",
    ).length,
    trial: rows.filter((r) => r.plan.kind === "trial").length,
    activeThisWeek: rows.filter((r) => within(r.lastSignInAt, 7, 0)).length,
  };
}

/** New accounts per UTC day for the last `days` days, oldest first, for the sign-ups chart. */
export function signupsPerDay(
  rows: readonly { joinedAt: string }[],
  days: number,
  now: Date,
): { t: string; count: number }[] {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const start = today - (days - 1) * DAY;
  const counts = new Array<number>(days).fill(0);
  for (const r of rows) {
    const at = Date.parse(r.joinedAt);
    if (at < start || at >= today + DAY) continue;
    counts[Math.floor((at - start) / DAY)]! += 1;
  }
  return counts.map((count, i) => ({
    t: new Date(start + i * DAY).toISOString(),
    count,
  }));
}

/** Change in percent from `before` to `now`, or null when there is nothing to compare with. */
export function changePercent(current: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((current - before) / before) * 100);
}

export const ACCOUNTS_CSV_HEADER = [
  "email",
  "name",
  "joined (UTC)",
  "email confirmed",
  "last sign-in (UTC)",
  "workspace",
  "role",
  "workspaces",
  "sites",
  "site domains",
  "plan",
  "plan status",
  "plan note",
  "events this month",
  "plan monthly events",
] as const;

const csvTime = (iso: string | null) =>
  iso ? iso.slice(0, 16).replace("T", " ") : null;

/** The accounts as CSV rows, in ACCOUNTS_CSV_HEADER order. */
export function accountCsvRows(
  rows: readonly AccountView[],
): (string | number | null)[][] {
  return rows.map((r) => [
    r.email,
    r.name,
    csvTime(r.joinedAt),
    r.confirmed ? "yes" : "no",
    csvTime(r.lastSignInAt),
    r.workspaceName,
    r.role,
    r.workspaceCount,
    r.siteCount,
    r.siteDomains.join(" "),
    r.plan.label,
    r.plan.kind,
    r.plan.detail || null,
    r.eventsThisMonth,
    r.eventsLimit,
  ]);
}
