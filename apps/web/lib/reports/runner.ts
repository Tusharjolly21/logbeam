import type { Mailer } from "@logbeam/mailer";
import { hasTraffic, loadReportData, type ReportData, type ReportStats } from "./data";
import { reportEmail, type ReportEmail } from "./email";
import { formatLocalDate, localDate } from "../timezone";
import { isDue, lastFullPeriod, type ReportPeriod } from "./period";
import { REPORT_FREQUENCIES, type ReportFrequency, type ReportRecipient, type ReportStore } from "./types";

const DAY = 86_400_000;
/** Send records older than this are dropped; a period this old can never be due again. */
const KEEP_SENDS_DAYS = 120;

export interface ReportRunnerDeps {
  store: ReportStore;
  stats: ReportStats;
  mailer: Mailer;
  /** The app's address for links. A function is resolved per run. */
  baseUrl: string | (() => string);
  replyTo?: string;
  now?: () => Date;
  onError?: (err: unknown, what: string) => void;
}

export interface RunTally {
  /** Subscriptions whose report was due in this run. */
  due: number;
  sent: number;
  /** Already sent by an earlier run. */
  alreadySent: number;
  /** The site had no page views in the period or the one before: nothing to report, no email. */
  noTraffic: number;
  failed: number;
}

const emptyTally = (): RunTally => ({ due: 0, sent: 0, alreadySent: 0, noTraffic: 0, failed: 0 });

/** Groups by site, so each site's numbers are read once however many people get its report. */
function bySite(recipients: ReportRecipient[]): Map<string, ReportRecipient[]> {
  const groups = new Map<string, ReportRecipient[]>();
  for (const r of recipients) groups.set(r.site.id, [...(groups.get(r.site.id) ?? []), r]);
  return groups;
}

/**
 * Sends the weekly and monthly reports that are due. Meant for an hourly job: each run sends what
 * came due since the last one (see period.ts for when that is), and a report claimed in the ledger
 * is never sent twice, even when two runs overlap. A report whose email fails is released, so the
 * next run retries it until its window closes.
 */
export function createReportRunner(deps: ReportRunnerDeps) {
  const now = deps.now ?? (() => new Date());
  const onError = deps.onError ?? (() => {});
  const baseUrl = () => (typeof deps.baseUrl === "function" ? deps.baseUrl() : deps.baseUrl);

  async function sendOne(r: ReportRecipient, period: ReportPeriod, data: ReportData): Promise<void> {
    const email = reportEmail({ site: r.site, period, data, baseUrl: baseUrl(), unsubscribeToken: r.unsubscribeToken });
    const result = await deps.mailer.send({
      to: r.email,
      subject: email.subject,
      html: email.html,
      text: email.text,
      category: "email_report",
      idempotencyKey: `email-report/${r.frequency}/${r.site.id}/${formatLocalDate(localDate(period.range.start, r.site.timezone))}/${r.userId}`,
      ...(email.unsubscribeUrl ? { unsubscribeUrl: email.unsubscribeUrl } : {}),
      ...(deps.replyTo ? { replyTo: deps.replyTo } : {}),
    });
    if (!result.ok) throw new Error(`report email not sent (${result.error}): ${result.message}`);
  }

  async function runFrequency(frequency: ReportFrequency, at: Date, tally: RunTally): Promise<void> {
    // Each site's period follows its own calendar, so the same run can close Sunday in Sydney but not yet in New York.
    const due = (await deps.store.recipients(frequency)).filter((r) => isDue(lastFullPeriod(frequency, at, r.site.timezone), r.site.timezone, r.createdAt, at));
    tally.due += due.length;
    for (const [siteId, group] of bySite(due)) {
      const period = lastFullPeriod(frequency, at, group[0]!.site.timezone);
      const claimed: ReportRecipient[] = [];
      for (const r of group) {
        if (await deps.store.claim(r.userId, siteId, frequency, period.range.start)) claimed.push(r);
        else tally.alreadySent++;
      }
      if (claimed.length === 0) continue;
      let data: ReportData;
      try {
        data = await loadReportData(deps.stats, siteId, period);
      } catch (err) {
        onError(err, `${frequency} report data for site ${siteId}`);
        for (const r of claimed) await deps.store.release(r.userId, siteId, frequency, period.range.start);
        tally.failed += claimed.length;
        continue;
      }
      if (!hasTraffic(data)) {
        // Claimed on purpose: the answer will not change, so later runs need not ask again.
        tally.noTraffic += claimed.length;
        continue;
      }
      for (const r of claimed) {
        try {
          await sendOne(r, period, data);
          tally.sent++;
        } catch (err) {
          onError(err, `${frequency} report of site ${siteId} to user ${r.userId}`);
          await deps.store.release(r.userId, siteId, frequency, period.range.start);
          tally.failed++;
        }
      }
    }
  }

  return {
    /** Sends every report that is due now. Never throws for one bad site or address; see the tally. */
    async run(): Promise<RunTally> {
      const at = now();
      const tally = emptyTally();
      for (const f of REPORT_FREQUENCIES) await runFrequency(f, at, tally);
      await deps.store.prune(new Date(at.getTime() - KEEP_SENDS_DAYS * DAY));
      return tally;
    },
  };
}

export type ReportRunner = ReturnType<typeof createReportRunner>;

/** The email someone would get for the last full period, for the preview on the settings page. No unsubscribe link. */
export async function previewReport(
  stats: ReportStats,
  site: { id: string; name: string; domain: string; timezone: string },
  frequency: ReportFrequency,
  baseUrl: string,
  now: Date = new Date(),
): Promise<ReportEmail> {
  const period = lastFullPeriod(frequency, now, site.timezone);
  const data = await loadReportData(stats, site.id, period);
  return reportEmail({ site, period, data, baseUrl, unsubscribeToken: null });
}
