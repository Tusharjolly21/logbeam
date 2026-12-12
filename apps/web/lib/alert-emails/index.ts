import "server-only";
import { createLimiter, createPostgresLimiter } from "@logbeam/auth";
import { emailBaseUrl } from "../auth-emails";
import { emailLogo } from "../brand/files";
import { poolFor } from "../db";
import { mail } from "../mail";
import { confirmationEmail } from "./emails";
import { createMemoryAlertRecipientStore } from "./memory-store";
import { createPostgresAlertRecipientStore } from "./postgres-store";
import { createAlertRecipientService, type AlertRecipientService, type ConfirmationToSend } from "./service";
import { ADDRESS_SENDS_PER_DAY, SITE_SENDS_PER_DAY } from "./types";

export { addErrorMessage, resendErrorMessage, type ExtraRecipient } from "./service";
export { isRecipientToken } from "./tokens";

const DAY = 24 * 3_600_000;
const g = globalThis as { __logbeamAlertRecipients?: AlertRecipientService };

/** Postgres when DATABASE_URL is set (apply db/postgres/037_alert_recipients.sql), memory in demo mode. */
export function alertRecipients(env: NodeJS.ProcessEnv = process.env): AlertRecipientService {
  if (g.__logbeamAlertRecipients) return g.__logbeamAlertRecipients;
  if (env.DATABASE_URL) {
    const db = poolFor(env.DATABASE_URL);
    g.__logbeamAlertRecipients = createAlertRecipientService({
      store: createPostgresAlertRecipientStore(db),
      siteLimiter: createPostgresLimiter(db, { name: "alert-recipient-site", max: SITE_SENDS_PER_DAY, windowMs: DAY }),
      addressLimiter: createPostgresLimiter(db, { name: "alert-recipient-address", max: ADDRESS_SENDS_PER_DAY, windowMs: DAY }),
    });
  } else if (env.LOGBEAM_DEMO_DATA === "1") {
    g.__logbeamAlertRecipients = createAlertRecipientService({
      store: createMemoryAlertRecipientStore(),
      siteLimiter: createLimiter(Date.now, SITE_SENDS_PER_DAY, DAY),
      addressLimiter: createLimiter(Date.now, ADDRESS_SENDS_PER_DAY, DAY),
    });
  } else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamAlertRecipients;
}

/** Confirmed extra addresses of a site, for the alert and site health jobs. Never throws: owners still get theirs. */
export async function extraAlertRecipients(siteId: string) {
  try {
    return await alertRecipients().active(siteId);
  } catch (e) {
    console.error(`[alert-emails] could not read extra addresses of site ${siteId}`, e);
    return [];
  }
}

/** Sends a confirmation email. Returns whether it went out; the address stays on the list either way. */
export async function sendConfirmation(send: ConfirmationToSend, site: { domain: string }, addedBy: string | null, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  try {
    const baseUrl = emailBaseUrl(env);
    const { mailer, replyTo } = mail();
    const message = confirmationEmail({ to: send.recipient.email, token: send.token, site, addedBy, baseUrl, logo: emailLogo(baseUrl) });
    const r = await mailer.send({ ...message, idempotencyKey: `alert-recipient-confirm/${send.recipient.id}/${send.recipient.confirmSentAt.toISOString()}`, ...(replyTo ? { replyTo } : {}) });
    if (!r.ok) console.error(`[alert-emails] confirmation not sent: ${r.error}: ${r.message}`);
    return r.ok;
  } catch (e) {
    console.error(`[alert-emails] confirmation not sent: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}
