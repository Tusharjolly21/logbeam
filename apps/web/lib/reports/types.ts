/** How often a report goes out: Monday mornings for the week before, or on the 1st for the month before. */
export type ReportFrequency = "weekly" | "monthly";
export const REPORT_FREQUENCIES: readonly ReportFrequency[] = ["weekly", "monthly"];

export function isReportFrequency(value: unknown): value is ReportFrequency {
  return value === "weekly" || value === "monthly";
}

/** One person getting one kind of report about one site. */
export interface ReportSubscription {
  userId: string;
  siteId: string;
  frequency: ReportFrequency;
  /** Random; the unsubscribe link in every email carries it. It only stops this one report. */
  unsubscribeToken: string;
  createdAt: Date;
}

/** A subscription whose person still belongs to the site's workspace, with what the email needs. */
export interface ReportRecipient extends ReportSubscription {
  email: string;
  site: { id: string; name: string; domain: string; timezone: string };
}

/** Persistence port: Postgres in production (db/postgres/021_email_reports.sql), memory in tests and demo mode. */
export interface ReportStore {
  /** The person's subscriptions, on every site. */
  listForUser(userId: string): Promise<ReportSubscription[]>;
  /** Turns a report on (an existing one keeps its token and start date) or off. */
  set(userId: string, siteId: string, frequency: ReportFrequency, on: boolean): Promise<void>;
  findByToken(token: string): Promise<ReportSubscription | null>;
  /** Stops the one report the token belongs to. Returns it, or null when it was already off. */
  removeByToken(token: string): Promise<ReportSubscription | null>;
  /** Stops every report of the person. Returns how many there were. */
  removeAllForUser(userId: string): Promise<number>;
  /** Every subscription of this kind whose person can still see the site. Removed members get nothing. */
  recipients(frequency: ReportFrequency): Promise<ReportRecipient[]>;
  /** Records the report for this period as sent. False when it already was. */
  claim(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<boolean>;
  /** Forgets a claim whose email could not be sent, so the next run retries it. */
  release(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<void>;
  /** Drops send records of periods that started before `before`; they can never be due again. */
  prune(before: Date): Promise<void>;
}
