import Link from "next/link";
import { PROVIDER_GUIDES } from "@/app/dashboard/[siteId]/settings/payment-providers";
import { listWords, type RevenueEmptyState } from "@/lib/revenue/readiness";
import { EmptyState } from "../card";
import { BagIcon } from "../icons";

/** What is connected, in words: "Dodo Payments is connected." */
function connectedText(state: Extract<RevenueEmptyState, { kind: "waiting" }>): string {
  if (state.listening.length > 0) {
    const names = listWords(state.listening.map((l) => PROVIDER_GUIDES[l.provider].name));
    return `${names} ${state.listening.length === 1 ? "is" : "are"} connected.`;
  }
  return "Your server key for payments is ready.";
}

/**
 * "Why people buy" with no purchases in the period. A site with payments connected is told so and pointed at a
 * longer range; only a site with nothing connected is asked to set revenue up.
 */
export function BuyersEmpty({ state, revenueHref }: { state: RevenueEmptyState; revenueHref: string }) {
  const waiting = state.kind === "waiting";
  return (
    <EmptyState
      icon={<BagIcon />}
      title="No purchases in this period"
      action={
        <Link href={revenueHref} className="btn btn-sm">
          {waiting ? "Open Revenue" : "Set up revenue"}
        </Link>
      }
    >
      {waiting
        ? `${connectedText(state)} This page shows what buyers have in common as soon as purchases come in. Try a longer date range.`
        : "Once purchases come in, this page shows what buyers have in common. Connect your payments on the Revenue page first."}
    </EmptyState>
  );
}
