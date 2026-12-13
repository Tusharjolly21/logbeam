import type { Role } from "@logbeam/auth";
import type { BillingInterval, SubscriptionStatus } from "@logbeam/billing";

/** The plan columns of a workspace's subscription row, as the admin area reads them. */
export interface PlanRecord {
  planId: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  /** "polar", "dodo", "logbeam" (a free plan given by LogBeam), or null for the old no-card trial. */
  provider: string | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

/** One person with an account, and the workspace that is theirs (the one they own, else the first they joined). */
export interface AccountRecord {
  userId: string;
  email: string;
  name: string | null;
  createdAt: Date;
  emailVerifiedAt: Date | null;
  /** Newest sign-in that is still open. Null once they signed out everywhere (sessions are deleted on sign-out). */
  lastSignInAt: Date | null;
  /** Workspaces they are a member of, theirs included. */
  workspaceCount: number;
  workspace: { id: string; name: string; role: Role } | null;
  /** That workspace's sites, oldest first (at most a few, for icons), and how many it has. */
  siteDomains: string[];
  siteCount: number;
  plan: PlanRecord | null;
  /** Billable events this calendar month (UTC), as last saved by the hourly count. Null before the first count. */
  eventsThisMonth: number | null;
}

export interface WaitlistRecord {
  email: string;
  /** The page they joined from, such as "/pricing". */
  source: string;
  createdAt: Date;
  /** Set once someone with this address has an account. */
  signedUpAt: Date | null;
}

/** A workspace's plan with who owns it, for the revenue page. */
export interface SubscriptionRecord {
  workspaceId: string;
  workspaceName: string;
  owner: { id: string; email: string; name: string | null } | null;
  plan: PlanRecord;
  /** When the payment provider last changed this plan (a start, renewal, failure, cancel). */
  lastEventAt: Date;
}

/** A site with its workspace and owner. */
export interface SiteRecord {
  id: string;
  domain: string;
  name: string;
  mode: "private" | "product";
  createdAt: Date;
  workspaceId: string;
  workspaceName: string;
  owner: { id: string; email: string } | null;
}

/** A site's health problem (db/postgres/034_site_health.sql), with the site and its owner. */
export interface IncidentRecord {
  siteId: string;
  domain: string;
  workspaceName: string;
  owner: { id: string; email: string } | null;
  kind: "stopped" | "refused";
  /** For refused: the collector's signal behind it. Empty for stopped. */
  reason: string;
  /** For origin_not_allowed: the refused origin. */
  detail: string;
  lastEventAt: Date | null;
  usualPerHour: number | null;
  startedAt: Date;
  /** When the owner was emailed about it; null when not (yet). */
  notifiedAt: Date | null;
  resolvedAt: Date | null;
}

/** Something the collector noticed about a site's tag (site_signals), with the site and its owner. */
export interface SignalRecord {
  siteId: string;
  domain: string;
  owner: { id: string; email: string } | null;
  signal: string;
  detail: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  seen: number;
}

/**
 * The newest trace each background job leaves in the database. There is no job log, so these are what the jobs wrote
 * last, not when they last ran.
 */
export interface JobTraces {
  /** Newest monthly event count saved for a workspace (the hourly usage job, and dashboard loads). */
  usageCountedAt: Date | null;
  /** Newest weekly or monthly report email, and how many went out in the last 7 days. */
  reportSentAt: Date | null;
  reportsLastWeek: number;
  /** Newest 80% / 100% plan email. */
  usageAlertAt: Date | null;
  /** Newest traffic alert that fired. */
  trafficAlertAt: Date | null;
  /** Newest site health email. */
  healthEmailAt: Date | null;
  exports: { total: number; failing: number; lastRunAt: Date | null };
}

/** What the admin area reads. Read-only on purpose: the admin area never changes anyone's data. */
export interface AdminReader {
  accounts(now: Date): Promise<AccountRecord[]>;
  waitlist(): Promise<WaitlistRecord[]>;
  subscriptions(): Promise<SubscriptionRecord[]>;
  sites(): Promise<SiteRecord[]>;
  /** Problems still open, and those fixed since `since`. */
  incidents(since: Date): Promise<IncidentRecord[]>;
  /** Signals seen since `since`. */
  signals(since: Date): Promise<SignalRecord[]>;
  jobs(now: Date): Promise<JobTraces>;
}
