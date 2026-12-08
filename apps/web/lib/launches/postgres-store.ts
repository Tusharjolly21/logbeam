import { randomUUID } from "node:crypto";
import type { SqlClient } from "../sql";
import { isPlatform, MAX_LAUNCHES_PER_SITE, type Launch, type LaunchStore, type NewLaunch } from "./types";

interface LaunchRow {
  id: string;
  site_id: string;
  name: string;
  platform: string;
  post_url: string;
  starts_at: Date;
  ends_at: Date;
  goal_id: string | null;
  share_token: string | null;
  created_at: Date;
}

const COLS = "id, site_id, name, platform, post_url, starts_at, ends_at, goal_id, share_token, created_at";
const toLaunch = (r: LaunchRow): Launch => ({
  id: r.id,
  siteId: r.site_id,
  name: r.name,
  platform: isPlatform(r.platform) ? r.platform : "other",
  postUrl: r.post_url,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  goalId: r.goal_id,
  shareToken: r.share_token,
  createdAt: r.created_at,
});

/** Table from db/postgres/032_launches.sql. Every statement is parameterized. */
export class PostgresLaunchStore implements LaunchStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string): Promise<Launch[]> {
    const { rows } = await this.db.query<LaunchRow>(`SELECT ${COLS} FROM launches WHERE site_id = $1 ORDER BY starts_at DESC, id`, [siteId]);
    return rows.map(toLaunch);
  }

  async get(siteId: string, id: string): Promise<Launch | null> {
    const { rows } = await this.db.query<LaunchRow>(`SELECT ${COLS} FROM launches WHERE site_id = $1 AND id = $2`, [siteId, id]);
    return rows[0] ? toLaunch(rows[0]) : null;
  }

  async byToken(token: string): Promise<Launch | null> {
    const { rows } = await this.db.query<LaunchRow>(`SELECT ${COLS} FROM launches WHERE share_token = $1`, [token]);
    return rows[0] ? toLaunch(rows[0]) : null;
  }

  /** A goal of another site is never linked: the goal must belong to the same site, or none is kept. */
  async add(siteId: string, input: NewLaunch): Promise<Launch | null> {
    const { rows } = await this.db.query<LaunchRow>(
      `INSERT INTO launches (id, site_id, name, platform, post_url, starts_at, ends_at, goal_id)
       SELECT $1, $2, $3, $4, $5, $6, $7, (SELECT id FROM goals WHERE id = $8 AND site_id = $2)
       WHERE (SELECT count(*) FROM launches WHERE site_id = $2) < $9
       RETURNING ${COLS}`,
      [this.newId(), siteId, input.name, input.platform, input.postUrl, input.startsAt, input.endsAt, input.goalId, MAX_LAUNCHES_PER_SITE],
    );
    return rows[0] ? toLaunch(rows[0]) : null;
  }

  async end(siteId: string, id: string, at: Date): Promise<Launch | null> {
    await this.db.query(`UPDATE launches SET ends_at = $3 WHERE site_id = $1 AND id = $2 AND $3 < ends_at AND $3 > starts_at`, [siteId, id, at]);
    return this.get(siteId, id);
  }

  async setShareToken(siteId: string, id: string, token: string | null): Promise<Launch | null> {
    const { rows } = await this.db.query<LaunchRow>(`UPDATE launches SET share_token = $3 WHERE site_id = $1 AND id = $2 RETURNING ${COLS}`, [siteId, id, token]);
    return rows[0] ? toLaunch(rows[0]) : null;
  }

  async remove(siteId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM launches WHERE site_id = $1 AND id = $2", [siteId, id]);
    return (rowCount ?? 0) > 0;
  }
}
