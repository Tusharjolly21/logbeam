import type { Queryable } from "./postgres-store";
import { DEFAULT_SHARE_OPTIONS, normalizeCards, type ShareLink, type ShareLinkStore } from "./share-links";

const COLS = "token, created_at, cards, password_hash, embed";

/** Postgres adapter for db/postgres/010_share_links.sql and 033_share_options.sql. */
export function createPostgresShareLinkStore(db: Queryable): ShareLinkStore {
  const toLink = (r: Record<string, any>): ShareLink => ({
    token: r.token as string,
    createdAt: new Date(r.created_at),
    cards: normalizeCards(r.cards ?? []) ?? [...DEFAULT_SHARE_OPTIONS.cards],
    passwordHash: (r.password_hash as string | null) ?? null,
    embed: r.embed === true,
  });
  return {
    async get(siteId) {
      const { rows } = await db.query(`SELECT ${COLS} FROM site_share_links WHERE site_id = $1`, [siteId]);
      return rows[0] ? toLink(rows[0]) : null;
    },

    // A new token keeps the link's options: replacing a leaked link should not reopen hidden cards.
    async set(siteId, token) {
      const { rows } = await db.query(
        `INSERT INTO site_share_links (site_id, token) VALUES ($1, $2)
         ON CONFLICT (site_id) DO UPDATE SET token = EXCLUDED.token, created_at = now()
         RETURNING ${COLS}`,
        [siteId, token],
      );
      return toLink(rows[0]!);
    },

    // A no-op update on conflict makes RETURNING give back the link already in place, in one statement.
    async setIfNone(siteId, token) {
      const { rows } = await db.query(
        `INSERT INTO site_share_links (site_id, token) VALUES ($1, $2)
         ON CONFLICT (site_id) DO UPDATE SET site_id = site_share_links.site_id
         RETURNING ${COLS}`,
        [siteId, token],
      );
      return toLink(rows[0]!);
    },

    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_share_links WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },

    async setOptions(siteId, o) {
      const { rows } = await db.query(`UPDATE site_share_links SET cards = $2, password_hash = $3, embed = $4 WHERE site_id = $1 RETURNING ${COLS}`, [siteId, o.cards, o.passwordHash, o.embed]);
      return rows[0] ? toLink(rows[0]) : null;
    },

    async find(token) {
      const { rows } = await db.query(`SELECT site_id, ${COLS} FROM site_share_links WHERE token = $1`, [token]);
      return rows[0] ? { siteId: rows[0].site_id as string, link: toLink(rows[0]) } : null;
    },
  };
}
