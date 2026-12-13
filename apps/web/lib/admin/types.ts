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

/** What the admin area reads. Read-only on purpose: the admin area never changes anyone's data. */
export interface AdminReader {
  accounts(now: Date): Promise<AccountRecord[]>;
  waitlist(): Promise<WaitlistRecord[]>;
  subscriptions(): Promise<SubscriptionRecord[]>;
  sites(): Promise<SiteRecord[]>;
}
