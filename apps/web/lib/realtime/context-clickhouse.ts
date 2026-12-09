import type { ClickHouseClient } from "../clickhouse-client";
import { personTitle } from "../persons/view";
import { LABEL_TRAITS } from "../persons/types";
import type { VisitorContextSource } from "./context";
import type { VisitorContext } from "./types";

/** How far back "3rd visit" counts. */
export const VISIT_LOOKBACK_DAYS = 30;

const chTs = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

function parseTrait(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Batch lookups for the live feed: each visitor's person (person_aliases, then their name traits
 * from person_properties, as on the People page) and their number of visits, which is distinct
 * session ids over the last VISIT_LOOKBACK_DAYS.
 */
export class ClickHouseVisitorContext implements VisitorContextSource {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly t = { events: "events", aliases: "person_aliases", properties: "person_properties" },
  ) {}

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async lookup(siteId: string, visitorIds: readonly string[], now: Date): Promise<Map<string, VisitorContext>> {
    const out = new Map<string, VisitorContext>();
    if (visitorIds.length === 0) return out;
    const since = new Date(now.getTime() - VISIT_LOOKBACK_DAYS * 86_400_000);
    const ids = [...visitorIds];
    const [visits, aliases] = await Promise.all([
      this.rows<{ visitor_id: string; visits: string }>(
        `SELECT visitor_id, uniqExact(session_id) AS visits FROM ${this.t.events}
         WHERE site_id = {site:String} AND ts >= {since:DateTime64(3, 'UTC')} AND ts <= {now:DateTime64(3, 'UTC')}
           AND visitor_id IN {ids:Array(String)} AND type IN ('pageview', 'event') AND session_id != ''
         GROUP BY visitor_id`,
        { site: siteId, since: chTs(since), now: chTs(now), ids },
      ),
      this.rows<{ visitor_id: string; person_id: string }>(
        `SELECT visitor_id, argMinMerge(person) AS person_id FROM ${this.t.aliases}
         WHERE site_id = {site:String} AND visitor_id IN {ids:Array(String)} GROUP BY visitor_id`,
        { site: siteId, ids },
      ),
    ]);
    for (const r of visits) out.set(r.visitor_id, { visits: Number(r.visits) });

    const people = aliases.filter((r) => r.person_id);
    if (people.length > 0) {
      const traits = await this.rows<{ person_id: string; key: string; current: string }>(
        `SELECT person_id, key, argMax(value, ts) AS current FROM ${this.t.properties}
         WHERE site_id = {site:String} AND person_id IN {ids:Array(String)} AND key IN {keys:Array(String)}
         GROUP BY person_id, key`,
        { site: siteId, ids: [...new Set(people.map((r) => r.person_id))], keys: [...LABEL_TRAITS] },
      );
      const props: Record<string, Record<string, unknown>> = {};
      for (const r of traits) (props[r.person_id] ??= {})[r.key] = parseTrait(r.current);
      for (const r of people) {
        const person = { id: r.person_id, name: personTitle(r.person_id, props[r.person_id] ?? {}).title };
        out.set(r.visitor_id, { ...out.get(r.visitor_id), person });
      }
    }
    return out;
  }
}
