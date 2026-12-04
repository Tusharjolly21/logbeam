import { randomUUID } from "node:crypto";
import { MAX_GOALS_PER_SITE, type CreateResult, type Goal, type GoalKind, type GoalStore, type NewGoal } from "./types";

import type { SqlClient } from "../sql";

export type { SqlClient };

interface GoalRow {
  id: string;
  site_id: string;
  kind: GoalKind;
  match: string;
  name: string;
  created_at: Date;
}

const toGoal = (r: GoalRow): Goal => ({ id: r.id, siteId: r.site_id, kind: r.kind, match: r.match, name: r.name, createdAt: r.created_at });

/** Goals table from db/postgres/002_goals.sql. Every statement is parameterized. */
export class PostgresGoalStore implements GoalStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string): Promise<Goal[]> {
    const { rows } = await this.db.query<GoalRow>(
      "SELECT id, site_id, kind, match, name, created_at FROM goals WHERE site_id = $1 ORDER BY created_at, id",
      [siteId],
    );
    return rows.map(toGoal);
  }

  /**
   * The unique index (site_id, kind, match) turns a duplicate into zero inserted rows, so
   * duplicates are race-free. The per-site limit is checked in the same statement; two
   * concurrent creates at the limit could both pass, which only bounds query size and is fine.
   */
  async create(siteId: string, input: NewGoal): Promise<CreateResult> {
    const { rows } = await this.db.query<GoalRow>(
      `INSERT INTO goals (id, site_id, kind, match, name)
       SELECT $1, $2, $3, $4, $5
       WHERE (SELECT count(*) FROM goals WHERE site_id = $2) < $6
       ON CONFLICT (site_id, kind, match) DO NOTHING
       RETURNING id, site_id, kind, match, name, created_at`,
      [this.newId(), siteId, input.kind, input.match, input.name, MAX_GOALS_PER_SITE],
    );
    if (rows[0]) return { ok: true, goal: toGoal(rows[0]) };
    const { rows: existing } = await this.db.query<{ n: number }>(
      "SELECT 1 AS n FROM goals WHERE site_id = $1 AND kind = $2 AND match = $3",
      [siteId, input.kind, input.match],
    );
    return { ok: false, error: existing.length > 0 ? "duplicate" : "limit" };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM goals WHERE site_id = $1 AND id = $2", [siteId, id]);
    return (rowCount ?? 0) > 0;
  }
}
