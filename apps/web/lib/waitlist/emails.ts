import { renderEmail, type EmailMessage } from "@logbeam/mailer";
import { DEMO_LINK } from "../demo/public-demo";
import { WAITLIST_PATH } from "../marketing/launch";

/** The leave link: a page that asks before removing anything, so a mail scanner opening it changes nothing. */
export function leaveUrl(baseUrl: string, token: string): string {
  return `${baseUrl}${WAITLIST_PATH}/leave?token=${encodeURIComponent(token)}`;
}

/** Sent once, when an address joins: says what happens next and how to leave. */
export function welcomeEmail(input: { to: string; baseUrl: string; leaveToken: string; trialDays: number; logo?: { url: string; width: number; height: number } }): EmailMessage {
  const body = renderEmail({
    eyebrow: "LogBeam waitlist",
    heading: "You're on the list",
    paragraphs: [
      `Thanks for your interest in LogBeam. We open for new accounts soon, with a ${input.trialDays}-day free trial on any plan.`,
      "We'll email you once more, the day you can start. Until then, the live demo shows the whole dashboard with sample data.",
    ],
    action: { label: "Open the live demo", url: `${input.baseUrl}${DEMO_LINK}` },
    footnote: "You got this because this address was entered on logbeam.io. If that wasn't you, or you changed your mind, leave the list below and we won't write again.",
    links: [{ label: "Leave the waitlist", url: leaveUrl(input.baseUrl, input.leaveToken) }],
    logo: input.logo,
  });
  return { to: input.to, subject: "You're on the LogBeam waitlist", category: "waitlist_welcome", ...body };
}
