/**
 * One row per purchase or refund, with retried deliveries collapsed (same event_id): visitor_id,
 * customer (user id when sent, else visitor id), ts, type, amount (cents), currency, order_id, payer_name and
 * payer_email (who paid, from the provider; max() so a webhook sent again with them fills an older copy without).
 * `where` is applied before collapsing (inner query, so the output aliases cannot shadow the columns) and must bind the site and range and select the types; `having` may add conditions on the
 * collapsed columns, e.g. "AND currency = {currency:String}".
 */
export function paymentRows(table: string, where: string, having = ""): string {
  return `SELECT event_id,
       any(type) AS type,
       any(visitor_id) AS visitor_id,
       any(who) AS customer,
       max(ts) AS ts,
       any(JSONExtractInt(props, 'amount_cents')) AS amount,
       any(JSONExtractString(props, 'currency')) AS currency,
       any(JSONExtractString(props, 'order_id')) AS order_id,
       max(JSONExtractString(props, 'payer_name')) AS payer_name,
       max(JSONExtractString(props, 'payer_email')) AS payer_email
FROM (SELECT event_id, type, visitor_id, if(user_id != '', user_id, visitor_id) AS who, ts, props FROM ${table} WHERE ${where})
GROUP BY event_id
HAVING 1 ${having}`;
}
