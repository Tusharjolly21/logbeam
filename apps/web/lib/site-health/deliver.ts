import { renderEmail, type EmailLogo, type Mailer } from "@logbeam/mailer";
import { forRecipient } from "../alert-emails/emails";
import { alertAudience, type ExtraRecipient } from "../alert-emails/service";
import type { HealthNotice } from "./monitor";
import { formatTime, problemText } from "./text";

export interface HealthDeliveryDeps {
  mailer: Mailer;
  replyTo?: string;
  /** Owners and admins of the workspace. */
  recipients(workspaceId: string): Promise<string[]>;
  /** Extra addresses that confirmed this site's alert emails. Each gets a link that stops them. */
  extras?(siteId: string): Promise<ExtraRecipient[]>;
  baseUrl: () => string;
  logo?: (baseUrl: string) => EmailLogo;
}

/** Subject and content of one health email. */
export function healthEmail(n: HealthNotice, baseUrl: string) {
  const { site } = n;
  if (n.type === "recovered") {
    return {
      subject: `${site.domain} is being counted again`,
      heading: `${site.domain} is being counted again`,
      paragraphs: [
        `LogBeam is counting visits from ${site.domain} again (checked ${formatTime(n.at, site.timezone, true)}).`,
        "Visits that were turned away or never sent while it was broken could not be counted.",
      ],
      action: { label: "Open the dashboard", url: `${baseUrl}/dashboard/${encodeURIComponent(site.id)}` },
      footnote: "You got this because we told you counting had stopped.",
    };
  }
  const t = problemText(n.problem, site);
  return {
    subject: n.problem.kind === "refused" ? `Visits to ${site.domain} are not being counted` : `${site.domain} stopped sending visits`,
    heading: t.title,
    paragraphs: [t.body, t.fix],
    action: { label: t.action.label, url: `${baseUrl}${t.action.href}` },
    footnote: "LogBeam checks every 10 minutes and emails a site's owners, admins and alert list at most once a day about it. We will email again when counting is back.",
  };
}

/**
 * Emails a health notice to the workspace's owners and admins and the site's confirmed extra addresses. Throws when it
 * could not be sent, so the job retries.
 */
export function createHealthDelivery(deps: HealthDeliveryDeps): (n: HealthNotice) => Promise<void> {
  return async (n) => {
    const [admins, extras] = await Promise.all([deps.recipients(n.site.workspaceId), deps.extras?.(n.site.id) ?? []]);
    const to = alertAudience(admins, extras);
    if (to.length === 0) throw new Error(`site ${n.site.id}: the workspace has no owner or admin to email`);
    const base = deps.baseUrl();
    const { subject, ...content } = healthEmail(n, base);
    const logo = deps.logo ? { logo: deps.logo(base) } : {};
    for (const who of to) {
      const { content: personal, unsubscribeUrl } = forRecipient({ ...content, ...logo }, who, n.site, base);
      const body = renderEmail(personal);
      const email = who.email;
      const r = await deps.mailer.send({
        to: email,
        subject,
        category: "site_health",
        idempotencyKey: `site-health/${n.site.id}/${n.type}/${n.at.toISOString()}/${email}`,
        ...(deps.replyTo ? { replyTo: deps.replyTo } : {}),
        ...(unsubscribeUrl ? { unsubscribeUrl } : {}),
        ...body,
      });
      if (!r.ok) throw new Error(`site health email not sent (${r.error}): ${r.message}`);
    }
  };
}
