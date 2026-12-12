import { renderEmail, type EmailContent, type EmailLogo } from "@logbeam/mailer";
import { CONFIRM_TTL_MS } from "./types";

/** The page a confirmation link opens. It asks before changing anything. */
export const CONFIRM_PATH = "/alert-emails/confirm";
/** The page the "stop these alerts" link opens. */
export const STOP_PATH = "/alert-emails/stop";
/** One-click unsubscribe for the List-Unsubscribe header (RFC 8058). */
export const STOP_API_PATH = "/api/alert-emails/stop";

const link = (baseUrl: string, path: string, token: string) => `${baseUrl}${path}?token=${encodeURIComponent(token)}`;

/** The email that asks an added address to confirm. Says who added it, and that ignoring it is enough. */
export function confirmationEmail(input: { to: string; token: string; site: { domain: string }; addedBy: string | null; baseUrl: string; logo?: EmailLogo }) {
  const { to, token, site, addedBy, baseUrl, logo } = input;
  const days = Math.round(CONFIRM_TTL_MS / 86_400_000);
  const who = addedBy ?? "Someone on the site's team";
  const body = renderEmail({
    heading: `Get alerts about ${site.domain}?`,
    paragraphs: [
      `${who} added ${to} to the alert emails for ${site.domain} in LogBeam, the website analytics tool.`,
      "You would get an email when traffic spikes or drops, and when the site stops being counted. Most weeks that is none at all.",
      "Nothing is sent until you confirm. Every alert has a link that stops them.",
    ],
    action: { label: "Confirm alerts", url: link(baseUrl, CONFIRM_PATH, token) },
    footnote: `The link works for ${days} days. If you don't know ${site.domain} or don't want these, ignore this email: you won't hear from us again.`,
    ...(logo ? { logo } : {}),
  });
  return { to, subject: `Confirm alert emails for ${site.domain}`, category: "alert_recipient_confirm", ...body };
}

/**
 * An alert's content as one recipient gets it. Owners and admins get it as is. An extra address also gets its own
 * small print, a link to a page that stops its alerts (scanners open links, so the page asks first), and the inbox's
 * one-click unsubscribe header on https installs.
 */
export function forRecipient(content: EmailContent, recipient: { stopToken: string | null }, site: { domain: string }, baseUrl: string): { content: EmailContent; unsubscribeUrl?: string } {
  if (!recipient.stopToken) return { content };
  const why = `You get this because you confirmed alert emails for ${site.domain}.`;
  return {
    content: {
      ...content,
      footnote: content.footnote ? `${content.footnote} ${why}` : why,
      links: [...(content.links ?? []), { label: `Stop alerts about ${site.domain}`, url: link(baseUrl, STOP_PATH, recipient.stopToken) }],
    },
    ...(baseUrl.startsWith("https://") ? { unsubscribeUrl: link(baseUrl, STOP_API_PATH, recipient.stopToken) } : {}),
  };
}
