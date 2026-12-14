import { REFUND_WINDOW_DAYS } from "../legal/content";
import { SELLER } from "./merchant";
import { FAQ, type IconName } from "./content";

export const PRICING_PAGE = {
  path: "/pricing",
  title: "LogBeam pricing: every feature on every plan",
  description: "Privacy-friendly analytics priced by monthly events, with every feature on every plan, a free trial, and cancel or refund terms in plain words.",
} as const;

const fromHome = (q: string) => {
  const f = FAQ.find((x) => x.q === q);
  if (!f) throw new Error(`pricing page: home FAQ has no "${q}"`);
  return f;
};

/** Billing questions, answered where people compare plans. Shared answers come from the home page's FAQ, so they never drift apart. */
export const BILLING_FAQ: readonly { icon: IconName; q: string; a: string }[] = [
  fromHome("How does the free trial work?"),
  {
    icon: "card",
    q: "Who charges my card?",
    a: `${SELLER.name}, our merchant of record. ${SELLER.name} takes the payment, sends your invoice and works out any sales tax or VAT for your country at checkout.`,
  },
  {
    icon: "ban",
    q: "Can I cancel any time?",
    a: "Yes, from the Billing page, with no email or call. Your plan stays active until the end of the month or year you paid for, and you are not charged again.",
  },
  {
    icon: "coin",
    q: "Do you give refunds?",
    a: `Yes. Ask within ${REFUND_WINDOW_DAYS} days of a plan's first charge, including the one at the end of the trial, or of a yearly renewal, and we refund it in full. Double charges and billing mistakes are refunded whenever you tell us.`,
  },
  {
    icon: "layers",
    q: "Can I change plans later?",
    a: "Yes. Moving up starts at once and you pay only the prorated difference. Moving down starts at your next renewal. During the trial, changing plans costs nothing.",
  },
  fromHome("What happens if I go over my plan?"),
  fromHome("Is every feature on every plan?"),
];
