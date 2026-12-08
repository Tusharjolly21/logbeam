import { randomUUID } from "node:crypto";
import type { SqlClient } from "../sql";
import { DEFAULT_WINDOW_DAYS, MAX_FUNNELS_PER_SITE, type CreateFunnelResult, type Funnel, type FunnelStep, type FunnelStore, type NewFunnel } from "./types";

interface FunnelRow {
  id: string;
  site_id: string;
  name: string;
  steps: FunnelStep[];
  window_days: number;
  created_at: Date;
}

const COLUMNS = "id, site_id, name, steps, window_days, created_at";
const toFunnel = (r: FunnelRow): Funnel => ({ id: r.id, siteId: r.site_id, name: r.name, steps: r.steps, windowDays: Number(r.window_days), createdAt: r.created_at });

/** Funnels table from db/postgres/006_funnels.sql (window_days from 026). Steps are a jsonb array. */
export class PostgresFunnelStore implements FunnelStore {
  constructor(
    private readonly db: SqlClient,
    private readonly newId: () => string = randomUUID,
  ) {}

  async list(siteId: string): Promise<Funnel[]> {
    const { rows } = await this.db.query<FunnelRow>(`SELECT ${COLUMNS} FROM funnels WHERE site_id = $1 ORDER BY created_at, id`, [siteId]);
    return rows.map(toFunnel);
  }

  /** Same shape as PostgresGoalStore.create: unique (site_id, name) index, soft per-site limit. */
  async create(siteId: string, input: NewFunnel): Promise<CreateFunnelResult> {
    const steps = input.steps.map(({ kind, match, name }) => ({ kind, match, name }));
    const { rows } = await this.db.query<FunnelRow>(
      `INSERT INTO funnels (id, site_id, name, steps, window_days)
       SELECT $1, $2, $3, $4::jsonb, $6::smallint
       WHERE (SELECT count(*) FROM funnels WHERE site_id = $2) < $5
       ON CONFLICT (site_id, name) DO NOTHING
       RETURNING ${COLUMNS}`,
      [this.newId(), siteId, input.name, JSON.stringify(steps), MAX_FUNNELS_PER_SITE, input.windowDays ?? DEFAULT_WINDOW_DAYS],
    );
    if (rows[0]) return { ok: true, funnel: toFunnel(rows[0]) };
    const { rows: existing } = await this.db.query("SELECT 1 FROM funnels WHERE site_id = $1 AND name = $2", [siteId, input.name]);
    return { ok: false, error: existing.length > 0 ? "duplicate" : "limit" };
  }

  async delete(siteId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query("DELETE FROM funnels WHERE site_id = $1 AND id = $2", [siteId, id]);
    return (rowCount ?? 0) > 0;
  }
}
