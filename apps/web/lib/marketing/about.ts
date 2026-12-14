import { DEFAULT_CATALOG } from "@logbeam/billing";
import { HELLO_EMAIL, SUPPORT_EMAIL } from "./company";
import { SELLER } from "./merchant";
import type { IconName } from "./content";

export const ABOUT_PAGE = {
  path: "/about",
  title: "About LogBeam",
  description: "LogBeam is privacy-friendly web and product analytics that shows which visits turn into sign-ups and revenue, with a script under 2 KB and no cookies.",
} as const;

/**
 * What LogBeam stands for. Each line is something the product does today (checked against the code and the
 * Privacy Policy), not a hope: change the code first, then the words.
 */
export const PRINCIPLES: readonly { icon: IconName; title: string; body: string }[] = [
  {
    icon: "ban",
    title: "Private by default",
    body: "No cookies, and visitor IP addresses are never stored. Unique visitors are counted with an anonymous id that changes every day.",
  },
  {
    icon: "pulse",
    title: "Small and fast",
    body: "The script is under 2 KB, so measuring your site never slows it down.",
  },
  {
    icon: "coin",
    title: "Revenue, not only visits",
    body: "Connect Stripe, Dodo Payments or Polar and every sale is tied to the visit, source and campaign that earned it.",
  },
  {
    icon: "shield",
    title: "Your data stays yours",
    body: "We never sell data, never show ads, and never use your analytics to train AI models. It is stored in Frankfurt, Germany.",
  },
  {
    icon: "assistant",
    title: "Ready for AI assistants",
    body: "Ask Claude, Cursor or any MCP assistant about your numbers in plain words, with a token you control.",
  },
  {
    icon: "people",
    title: "People who answer",
    body: "Every support email is answered by someone who builds LogBeam, not a script or a call centre.",
  },
];

/** The plain facts a customer, reviewer or payment partner looks for. */
export const COMPANY_FACTS: readonly { icon: IconName; label: string; value: string; href?: string }[] = [
  { icon: "globe", label: "Website", value: "logbeam.io", href: "/" },
  { icon: "chart", label: "What we sell", value: "Analytics plans for websites and apps, billed monthly or yearly" },
  { icon: "clock", label: "Free trial", value: `${DEFAULT_CATALOG.trial.days} days on any plan` },
  { icon: "card", label: "Payments", value: `Sold through ${SELLER.name}, our merchant of record, in ${SELLER.currencyCount} currencies` },
  { icon: "server", label: "Where data lives", value: "Frankfurt, Germany" },
  { icon: "help", label: "Support", value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
  { icon: "mail", label: "General", value: HELLO_EMAIL, href: `mailto:${HELLO_EMAIL}` },
];
