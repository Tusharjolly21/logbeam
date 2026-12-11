import type { WaitlistStore } from "./types";

interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
}

/** The waitlist in Postgres: the waitlist_entries table (db/postgres/036_waitlist.sql). */
export class PostgresWaitlistStore implements WaitlistStore {
  constructor(private readonly db: Queryable) {}

  async add(entry: { email: string; source: string; leaveTokenHash: string; createdAt: Date }): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `INSERT INTO waitlist_entries (email, source, leave_token_hash, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [entry.email, entry.source, entry.leaveTokenHash, entry.createdAt],
    );
    return rowCount === 1;
  }

  async removeByLeaveToken(leaveTokenHash: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM waitlist_entries WHERE leave_token_hash = $1", [leaveTokenHash]);
    return (rowCount ?? 0) > 0;
  }

  async count(): Promise<number> {
    const { rows } = await this.db.query("SELECT count(*)::int AS n FROM waitlist_entries");
    return Number(rows[0]?.n ?? 0);
  }
}
