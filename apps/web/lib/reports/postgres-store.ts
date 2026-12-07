import type { SqlClient } from "../sql";
import { randomToken } from "./token";
import type { ReportFrequency, ReportRecipient, ReportStore, ReportSubscription } from "./types";

interface SubRow {
  user_id: string;
  site_id: string;
  frequency: ReportFrequency;
  unsubscribe_token: string;
  created_at: Date;
}

interface RecipientRow extends SubRow {
  email: string;
  site_name: string;
  domain: string;
  timezone: string;
}

const COLS = "user_id, site_id, frequency, unsubscribe_token, created_at";
const toSub = (r: SubRow): ReportSubscription => ({ userId: r.user_id, siteId: r.site_id, frequency: r.frequency, unsubscribeToken: r.unsubscribe_token, createdAt: r.created_at });
// period_start is a date; pass "YYYY-MM-DD" so the server time zone never shifts it.
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Tables from db/postgres/021_email_reports.sql. Every statement is parameterized. */
export class PostgresReportStore implements ReportStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newToken: () => string = randomToken,
  ) {}

  async listForUser(userId: string): Promise<ReportSubscription[]> {
    const { rows } = await this.db.query<SubRow>(`SELECT ${COLS} FROM email_report_subscriptions WHERE user_id = $1 ORDER BY site_id, frequency`, [userId]);
    return rows.map(toSub);
  }

  async set(userId: string, siteId: string, frequency: ReportFrequency, on: boolean): Promise<void> {
    if (on) {
      await this.db.query(
        `INSERT INTO email_report_subscriptions (user_id, site_id, frequency, unsubscribe_token) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, site_id, frequency) DO NOTHING`,
        [userId, siteId, frequency, this.newToken()],
      );
    } else {
      await this.db.query("DELETE FROM email_report_subscriptions WHERE user_id = $1 AND site_id = $2 AND frequency = $3", [userId, siteId, frequency]);
    }
  }

  async findByToken(token: string): Promise<ReportSubscription | null> {
    const { rows } = await this.db.query<SubRow>(`SELECT ${COLS} FROM email_report_subscriptions WHERE unsubscribe_token = $1`, [token]);
    return rows[0] ? toSub(rows[0]) : null;
  }

  async removeByToken(token: string): Promise<ReportSubscription | null> {
    const { rows } = await this.db.query<SubRow>(`DELETE FROM email_report_subscriptions WHERE unsubscribe_token = $1 RETURNING ${COLS}`, [token]);
    return rows[0] ? toSub(rows[0]) : null;
  }

  async removeAllForUser(userId: string): Promise<number> {
    const { rowCount } = await this.db.query("DELETE FROM email_report_subscriptions WHERE user_id = $1", [userId]);
    return rowCount ?? 0;
  }

  /** Joined with memberships, so someone removed from the workspace stops getting its reports. */
  async recipients(frequency: ReportFrequency): Promise<ReportRecipient[]> {
    const { rows } = await this.db.query<RecipientRow>(
      `SELECT r.user_id, r.site_id, r.frequency, r.unsubscribe_token, r.created_at, u.email, s.name AS site_name, s.domain, s.timezone
         FROM email_report_subscriptions r
         JOIN sites s ON s.id = r.site_id
         JOIN memberships m ON m.workspace_id = s.workspace_id AND m.user_id = r.user_id
         JOIN users u ON u.id = r.user_id
        WHERE r.frequency = $1
        ORDER BY r.site_id, r.user_id`,
      [frequency],
    );
    return rows.map((r) => ({ ...toSub(r), email: r.email, site: { id: r.site_id, name: r.site_name, domain: r.domain, timezone: r.timezone } }));
  }

  async claim(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `INSERT INTO email_report_sends (user_id, site_id, frequency, period_start) VALUES ($1, $2, $3, $4::date) ON CONFLICT DO NOTHING`,
      [userId, siteId, frequency, day(periodStart)],
    );
    return (rowCount ?? 0) > 0;
  }

  async release(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<void> {
    await this.db.query("DELETE FROM email_report_sends WHERE user_id = $1 AND site_id = $2 AND frequency = $3 AND period_start = $4::date", [userId, siteId, frequency, day(periodStart)]);
  }

  async prune(before: Date): Promise<void> {
    await this.db.query("DELETE FROM email_report_sends WHERE period_start < $1::date", [day(before)]);
  }
}
