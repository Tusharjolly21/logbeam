/** Mirrors hasBase in props.ts: the provider said what the payment is worth in the merchant's currency. */
const HAS_BASE = "(JSONType(props, 'base_amount_cents') IN ('Int64', 'UInt64', 'Double') AND JSONExtractString(props, 'base_currency') != '')";

/**
 * One row per purchase or refund, with retried deliveries collapsed (same event_id): visitor_id,
 * customer (user id when sent, else visitor id), ts, type, amount (cents) and currency (the provider's base amount
 * when it gave one, see hasBase, with charged_amount and charged_currency then what the buyer paid, else as charged
 * with charged_currency ''), order_id, payer_name and
 * payer_email (who paid, from the provider; max() so a webhook sent again with them fills an older copy without).
 * A copy with a base amount wins over one without (argMax by has_base), for the same reason.
 * `where` is applied before collapsing (inner query, so the output aliases cannot shadow the columns) and must bind the site and range and select the types; `having` may add conditions on the
 * collapsed columns, e.g. "AND currency = {currency:String}".
 */
export function paymentRows(table: string, where: string, having = ""): string {
  return `SELECT event_id,
       any(type) AS type,
       any(visitor_id) AS visitor_id,
       any(who) AS customer,
       max(ts) AS ts,
       argMax(if(has_base, toInt64(JSONExtractFloat(props, 'base_amount_cents')), JSONExtractInt(props, 'amount_cents')), has_base) AS amount,
       argMax(if(has_base, JSONExtractString(props, 'base_currency'), JSONExtractString(props, 'currency')), has_base) AS currency,
       argMax(if(has_base, JSONExtractInt(props, 'amount_cents'), 0), has_base) AS charged_amount,
       argMax(if(has_base, JSONExtractString(props, 'currency'), ''), has_base) AS charged_currency,
       any(JSONExtractString(props, 'order_id')) AS order_id,
       max(JSONExtractString(props, 'payer_name')) AS payer_name,
       max(JSONExtractString(props, 'payer_email')) AS payer_email
FROM (SELECT event_id, type, visitor_id, if(user_id != '', user_id, visitor_id) AS who, ts, props, ${HAS_BASE} AS has_base FROM ${table} WHERE ${where})
GROUP BY event_id
HAVING 1 ${having}`;
}
