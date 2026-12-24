import { createHmac } from "node:crypto";
import { renderEmail, type Mailer } from "@logbeam/mailer";
import type { SecretBox } from "@logbeam/sites";
import { forRecipient } from "../alert-emails/emails";
import { alertAudience, type ExtraRecipient } from "../alert-emails/service";
import { emailLogo } from "../brand/files";
import { reason } from "../insights/text";
import type { AlertEvent } from "./engine";
import { assertPublicTarget, type ResolveHost } from "./validate";
import { lastWindowWords } from "./view";

export interface DeliveryDeps {
  mailer: Mailer;
  replyTo?: string;
  /** Owners and admins of the workspace. */
  recipients(workspaceId: string): Promise<string[]>;
  /** Extra addresses that confirmed this site's alert emails. Each gets a link that stops them. */
  extras?(siteId: string): Promise<ExtraRecipient[]>;
  /** Opens sealed Slack and webhook URLs and secrets. Null when LOGBEAM_SECRETS_KEY is not set. */
  box: SecretBox | null;
  baseUrl: () => string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Resolves a target's host before each POST, to refuse private addresses. Left out on Workers. */
  resolve?: ResolveHost;
}

const num = (n: number) => n.toLocaleString("en-US");

/** The sentence every channel leads with. */
export function headline(e: AlertEvent): string {
  return e.alert.kind === "spike"
    ? `Traffic spike on ${e.site.domain}: ${num(e.visitors)} visitors in ${lastWindowWords(e.windowMinutes)} (alert at ${num(e.alert.threshold)}).`
    : `Traffic drop on ${e.site.domain}: ${num(e.visitors)} visitors in the last 24 hours, down from ${num(e.previousVisitors ?? 0)} the day before (alert below ${num(e.alert.threshold)}).`;
}

/** "Why: most of the rise came from …", or null when there is no clear reason. */
export function why(e: AlertEvent): string | null {
  const r = e.explanation ? reason(e.explanation) : null;
  return r ? `Why: ${r.charAt(0).toLowerCase()}${r.slice(1)}` : null;
}

/** The JSON body of a webhook alert. */
export function webhookPayload(e: AlertEvent, dashboardUrl: string) {
  return {
    type: `traffic.${e.alert.kind}`,
    alert_id: e.alert.id,
    site: { id: e.site.id, domain: e.site.domain },
    visitors: e.visitors,
    previous_visitors: e.previousVisitors,
    threshold: e.alert.threshold,
    window_minutes: e.windowMinutes,
    at: e.at.toISOString(),
    dashboard_url: dashboardUrl,
    text: headline(e),
    explanation: e.explanation
      ? {
          text: why(e),
          compared_visitors: e.explanation.previous,
          drivers: e.explanation.drivers.map((d) => ({ dimension: d.dimension, value: d.key, visitors: d.current, previous_visitors: d.previous, change: d.delta, new: d.isNew })),
          landing_page: e.explanation.landing?.key ?? null,
        }
      : null,
  };
}

/**
 * Signature header for a webhook body, like Stripe's: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">`.
 * Receivers recompute it with the alert's signing secret and refuse old timestamps.
 */
export function signature(secret: string, body: string, at: Date): string {
  const t = Math.floor(at.getTime() / 1000);
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

/** Sends one fired alert on its channel. Throws when it could not be sent, so the job retries it on its next run. */
export function createAlertDelivery(deps: DeliveryDeps): (e: AlertEvent) => Promise<void> {
  const doFetch = deps.fetch ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 10_000;

  const open = (sealed: string | null, what: string) => {
    if (!sealed) throw new Error(`alert has no ${what}`);
    if (!deps.box) throw new Error("LOGBEAM_SECRETS_KEY is not set, so Slack and webhook alerts cannot be sent");
    const value = deps.box.open(sealed);
    if (value === null) throw new Error(`alert ${what} cannot be opened with this LOGBEAM_SECRETS_KEY`);
    return value;
  };

  async function post(url: string, body: string, headers: Record<string, string>) {
    await assertPublicTarget(url, deps.resolve);
    // No redirects: a 3xx could point the request somewhere the URL check never saw.
    const res = await doFetch(url, { method: "POST", body, headers: { "content-type": "application/json", "user-agent": "LogBeam-Alerts/1", ...headers }, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    if (res.status < 200 || res.status >= 300) throw new Error(`alert POST answered ${res.status}`);
  }

  return async (e) => {
    const base = deps.baseUrl();
    const dashboard = `${base}/dashboard/${encodeURIComponent(e.site.id)}`;
    switch (e.alert.channel) {
      case "email": {
        const [admins, extras] = await Promise.all([deps.recipients(e.site.workspaceId), deps.extras?.(e.site.id) ?? []]);
        const to = alertAudience(admins, extras);
        if (to.length === 0) throw new Error(`alert ${e.alert.id}: the workspace has no owner or admin to email`);
        const spike = e.alert.kind === "spike";
        const content = {
          heading: spike ? `Traffic spike on ${e.site.domain}` : `Traffic drop on ${e.site.domain}`,
          paragraphs: [
            headline(e),
            ...(why(e) ? [why(e)!] : []),
            spike
              ? "Someone may be linking to you right now. The live view shows where the visitors come from."
              : "A sudden drop often means the tracking script was removed or the site is down. Check that pages still load and send events.",
          ],
          action: { label: spike ? "Open the live view" : "Open the dashboard", url: spike ? `${dashboard}/realtime` : dashboard },
          footnote: spike ? "You get this at most once every 12 hours per alert." : "You get this at most once a day per alert.",
          logo: emailLogo(base),
        };
        for (const who of to) {
          const { content: personal, unsubscribeUrl } = forRecipient(content, who, e.site, base);
          const body = renderEmail(personal);
          const email = who.email;
          const r = await deps.mailer.send({
            to: email,
            subject: `${spike ? "Traffic spike" : "Traffic drop"} on ${e.site.domain}`,
            category: "traffic_alert",
            idempotencyKey: `traffic-alert/${e.alert.id}/${e.at.toISOString()}/${email}`,
            ...(deps.replyTo ? { replyTo: deps.replyTo } : {}),
            ...(unsubscribeUrl ? { unsubscribeUrl } : {}),
            ...body,
          });
          if (!r.ok) throw new Error(`traffic alert email not sent (${r.error}): ${r.message}`);
        }
        return;
      }
      case "slack":
        return post(open(e.alert.targetSealed, "Slack URL"), JSON.stringify({ text: [headline(e), why(e), `<${dashboard}|Open the dashboard>`].filter(Boolean).join(" ") }), {});
      case "webhook": {
        const body = JSON.stringify(webhookPayload(e, dashboard));
        return post(open(e.alert.targetSealed, "webhook URL"), body, { "x-logbeam-event": `traffic.${e.alert.kind}`, "x-logbeam-signature": signature(open(e.alert.secretSealed, "signing secret"), body, e.at) });
      }
    }
  };
}
