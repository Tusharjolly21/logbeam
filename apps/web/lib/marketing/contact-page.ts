import { DEMO_LINK } from "../demo/public-demo";
import { isTopic, type ContactTopic } from "../contact/core";
import { HELLO_EMAIL, REPLY_TIME, SUPPORT_EMAIL } from "./company";
import { MERCHANTS, SELLER, type Merchant } from "./merchant";
import type { IconName } from "./content";

export const CONTACT_PAGE = {
  path: "/contact",
  title: "Contact LogBeam",
  description: `Questions about LogBeam, a bill, a refund or your data? Email ${SUPPORT_EMAIL} or send the form, and a person replies ${REPLY_TIME}.`,
} as const;

/** Whether a channel's icon is a payment provider's own logo (BrandMark) rather than a line icon. */
export const isMerchantIcon = (icon: IconName | Merchant["id"]): icon is Merchant["id"] => Object.hasOwn(MERCHANTS, icon);

/** The addresses the page lists beside the form. The seller's row shows its own logo, never a letter. */
export const CONTACT_CHANNELS: readonly { icon: IconName | Merchant["id"]; title: string; body: string; email: string }[] = [
  { icon: "help", title: "Support", body: "Your account, the dashboard, installing the script, a bill or a refund.", email: SUPPORT_EMAIL },
  { icon: "mail", title: "Everything else", body: "Partnerships, press, privacy questions and data requests.", email: HELLO_EMAIL },
  { icon: SELLER.id, title: `Payments, through ${SELLER.name}`, body: `${SELLER.name} is our merchant of record and can help with any charge or invoice too.`, email: SELLER.supportEmail },
];

/** Answers people often look for before writing. */
export const CONTACT_SHORTCUTS: readonly { icon: IconName; label: string; href: string }[] = [
  { icon: "code", label: "Install docs", href: "/docs" },
  { icon: "coin", label: "Refund and cancellation policy", href: "/refunds" },
  { icon: "card", label: "Pricing", href: "/pricing" },
  { icon: "shield", label: "Privacy Policy", href: "/privacy" },
  { icon: "eye", label: "Live demo", href: DEMO_LINK },
];

/** The topic a link can preselect (/contact?topic=billing); anything else starts on "Help with LogBeam". */
export function initialTopic(raw: unknown): ContactTopic {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isTopic(value) ? value : "support";
}
