import type { SqlClient } from "../sql";
import type { AlertRecipient, AlertRecipientStore } from "./types";

const COLUMNS = "id, site_id, email, added_by, confirm_token_hash, confirm_sent_at, confirmed_at, stopped_at, stop_token, created_at";

interface Row {
  id: string;
  site_id: string;
  email: string;
  added_by: string | null;
  confirm_token_hash: string;
  confirm_sent_at: Date;
  confirmed_at: Date | null;
  stopped_at: Date | null;
  stop_token: string;
  created_at: Date;
}

const toRecipient = (r: Row): AlertRecipient => ({
  id: r.id,
  siteId: r.site_id,
  email: r.email,
  addedBy: r.added_by,
  confirmTokenHash: r.confirm_token_hash,
  confirmSentAt: new Date(r.confirm_sent_at),
  confirmedAt: r.confirmed_at ? new Date(r.confirmed_at) : null,
  stoppedAt: r.stopped_at ? new Date(r.stopped_at) : null,
  stopToken: r.stop_token,
  createdAt: new Date(r.created_at),
});

const one = (rows: Row[]) => (rows[0] ? toRecipient(rows[0]) : null);

/** Table from db/postgres/037_alert_recipients.sql. Every statement is parameterized. */
export function createPostgresAlertRecipientStore(db: SqlClient): AlertRecipientStore {
  return {
    async list(siteId) {
      const { rows } = await db.query<Row>(`SELECT ${COLUMNS} FROM site_alert_recipients WHERE site_id = $1 ORDER BY created_at, id`, [siteId]);
      return rows.map(toRecipient);
    },
    // Inserts only under the cap, in one statement. Two adds racing at the cap can both pass; it only bounds the list.
    async add(r, max) {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO site_alert_recipients (id, site_id, email, added_by, confirm_token_hash, confirm_sent_at, stop_token, created_at)
         SELECT $1, $2, $3, $4, $5, $6, $7, $6 WHERE (SELECT count(*) FROM site_alert_recipients WHERE site_id = $2) < $8
         ON CONFLICT (site_id, email) DO NOTHING
         RETURNING id`,
        [r.id, r.siteId, r.email, r.addedBy, r.confirmTokenHash, r.confirmSentAt, r.stopToken, max],
      );
      if (rows.length === 1) return "added";
      const { rows: existing } = await db.query<{ id: string }>("SELECT id FROM site_alert_recipients WHERE site_id = $1 AND email = $2", [r.siteId, r.email]);
      return existing.length > 0 ? "exists" : "limit";
    },
    async renewConfirm(siteId, id, tokenHash, at) {
      const { rows } = await db.query<Row>(
        `UPDATE site_alert_recipients SET confirm_token_hash = $3, confirm_sent_at = $4
          WHERE site_id = $1 AND id = $2 AND confirmed_at IS NULL AND stopped_at IS NULL RETURNING ${COLUMNS}`,
        [siteId, id, tokenHash, at],
      );
      return one(rows);
    },
    async findByConfirmHash(hash) {
      return one((await db.query<Row>(`SELECT ${COLUMNS} FROM site_alert_recipients WHERE confirm_token_hash = $1`, [hash])).rows);
    },
    async findByStopToken(token) {
      return one((await db.query<Row>(`SELECT ${COLUMNS} FROM site_alert_recipients WHERE stop_token = $1`, [token])).rows);
    },
    async confirm(id, at) {
      const { rows } = await db.query<Row>(
        `UPDATE site_alert_recipients SET confirmed_at = $2 WHERE id = $1 AND confirmed_at IS NULL AND stopped_at IS NULL RETURNING ${COLUMNS}`,
        [id, at],
      );
      return one(rows);
    },
    async stop(id, at) {
      const { rows } = await db.query<Row>(`UPDATE site_alert_recipients SET stopped_at = $2 WHERE id = $1 AND stopped_at IS NULL RETURNING ${COLUMNS}`, [id, at]);
      return one(rows);
    },
    async remove(siteId, id) {
      const { rows } = await db.query<{ id: string }>("DELETE FROM site_alert_recipients WHERE site_id = $1 AND id = $2 RETURNING id", [siteId, id]);
      return rows.length === 1;
    },
  };
}
