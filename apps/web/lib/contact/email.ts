import { renderEmail, type EmailMessage } from "@logbeam/mailer";
import { topicLabel, type ContactMessage } from "./core";

/**
 * The email the support inbox gets for one contact form message. The sender's address goes in Reply-To, so
 * pressing Reply answers them; nothing is ever sent to that address from the form, so it cannot be used to
 * mail strangers.
 */
export function contactEmail(m: ContactMessage, to: string, receivedAt: Date): EmailMessage {
  const from = m.name ? `${m.name} <${m.email}>` : m.email;
  const body = renderEmail({
    eyebrow: `Contact form · ${topicLabel(m.topic)}`,
    heading: m.name ? `Message from ${m.name}` : "New message",
    paragraphs: m.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
    footnote: `From ${from}. Sent from logbeam.io/contact at ${receivedAt.toISOString().replace("T", " ").slice(0, 16)} UTC. Reply to this email to answer.`,
  });
  return {
    to,
    replyTo: m.email,
    subject: `[${topicLabel(m.topic)}] ${m.name || m.email}`.slice(0, 200),
    category: "contact_form",
    ...body,
  };
}
