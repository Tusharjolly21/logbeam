"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useId, useState } from "react";
import type { BillingInterval } from "@logbeam/billing";
import type { PricingView } from "@/lib/marketing/pricing";
import { formatLocalPrice, planPriceIn, useLocalCurrency } from "@/lib/marketing/local-currency";
import { CountUp } from "../count-up";
import { CurrencyPicker } from "../currency-picker";
import { ClockIcon, CoinIcon, GlobeIcon, LayersIcon, PeopleIcon, ShieldIcon } from "../icons";
import { Segmented } from "../segmented";
import { LAUNCH, launchCopy } from "@/lib/marketing/launch";

const THUMB = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;

/**
 * One card for the whole ladder: drag the slider (or use the arrow keys) to your monthly events
 * and the price springs to the plan that fits. The control is a native range input laid over a
 * drawn track, so it keeps every keyboard and screen reader behaviour of a real slider.
 */
export function Pricing({ view }: { view: PricingView }) {
  const [index, setIndex] = useState(1);
  const [interval, setBilling] = useState<BillingInterval>("month");
  const reduce = useReducedMotion();
  const id = useId();
  const tiers = view.tiers;
  const tier = tiers[index]!;
  const last = tiers.length - 1;
  const pct = last === 0 ? 0 : (index / last) * 100;
  const { currency, choices, pick } = useLocalCurrency();
  const price = planPriceIn({ month: tier.price.month.totalCents, year: tier.price.year.totalCents }, interval, currency);
  const money = (n: number) => formatLocalPrice(n, currency);

  return (
    <div className="tray mx-auto mt-14 max-w-3xl">
      <div className="tray-body p-6 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label htmlFor={id} className="text-sm font-medium text-muted">
            Events per month
          </label>
          <div className="flex items-center gap-2">
            <Segmented
              label="Billing period"
              items={[
                { key: "month", label: "Monthly" },
                { key: "year", label: "Yearly" },
              ]}
              value={interval}
              onChange={(k) => setBilling(k as BillingInterval)}
            />
            {view.yearlyMonthsFree > 0 && <span className="chip !border-transparent !bg-accent/10 !text-accent">{view.yearlyMonthsFree} months free</span>}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <div className="tabular font-display text-[clamp(2.75rem,7vw,4rem)] font-semibold leading-none tracking-[-0.035em]">{tier.events}</div>
            <div className="mt-2 text-sm text-muted">events a month, pooled across your sites</div>
          </div>
          <div className="sm:text-right">
            <div className="tabular font-display text-[clamp(2.75rem,7vw,4rem)] font-semibold leading-none tracking-[-0.035em]">
              {/* Keyed by currency: a new currency starts from its own number instead of counting across units. */}
              <CountUp key={currency} value={price.perMonth} format={money} />
              <span className="ml-1 text-base font-medium tracking-normal text-muted">/month</span>
            </div>
            <div className="mt-2 h-5 text-sm text-muted">{interval === "year" ? `${money(price.total)} billed yearly` : "billed monthly"}</div>
          </div>
        </div>

        {/* Inset by half a thumb, so the thumb stays on the card at both ends. */}
        <div className="relative mx-3.5 mt-9 h-10">
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-tray" />
          <motion.div
            className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-accent"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={reduce ? { duration: 0 } : THUMB}
          />
          <input
            id={id}
            type="range"
            min={0}
            max={last}
            step={1}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            aria-valuetext={`${tier.events} events a month, ${money(price.perMonth)} a month`}
            className="peer absolute inset-0 z-10 h-full w-full cursor-grab opacity-0 active:cursor-grabbing"
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute top-1/2 size-7 rounded-full border border-line bg-surface-1 shadow-[var(--shadow-pop)] peer-focus-visible:ring-4 peer-focus-visible:ring-accent/30"
            style={{ x: "-50%", y: "-50%" }}
            initial={false}
            animate={{ left: `${pct}%` }}
            transition={reduce ? { duration: 0 } : THUMB}
          />
        </div>
        <div className="-mx-1 mt-2 flex justify-between text-xs text-muted" aria-hidden>
          {tiers.map((t, i) => (
            <button
              key={t.id}
              type="button"
              tabIndex={-1}
              onClick={() => setIndex(i)}
              className={`tabular rounded px-1 transition-colors hover:text-ink ${i === index ? "font-semibold text-ink" : ""}`}
            >
              {t.events}
            </button>
          ))}
        </div>

        <ul className="mt-8 grid gap-3 border-t border-line pt-7 text-[0.9375rem] sm:grid-cols-2">
          {[
            { Icon: GlobeIcon, text: `${tier.sites} websites` },
            { Icon: PeopleIcon, text: tier.seats === 1 ? "1 team seat" : `${tier.seats} team seats` },
            { Icon: ClockIcon, text: `${tier.retention} of data history` },
            { Icon: LayersIcon, text: "Every feature included" },
            { Icon: CoinIcon, text: "Revenue attribution and MCP access" },
            { Icon: ShieldIcon, text: "No overage charges" },
          ].map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-[9px] border border-line bg-surface-2 text-muted" aria-hidden>
                <Icon width={15} height={15} />
              </span>
              {text}
            </li>
          ))}
        </ul>

        {choices.length > 1 && (
          <p className="mt-6 flex items-center justify-center gap-1 text-xs text-muted sm:justify-start">
            Prices in <CurrencyPicker value={currency} choices={choices} onChange={pick} />
            <span aria-hidden="true">·</span>
            <span>You pay in this currency at checkout.</span>
          </p>
        )}

        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-sm text-muted">
            {launchCopy(undefined, view.trialDays).pricingNote}
          </p>
          <Link href={LAUNCH.href} className="btn btn-primary h-11 w-full shrink-0 whitespace-nowrap rounded-full !px-6 sm:w-auto">
            {LAUNCH.label}
          </Link>
        </div>
      </div>
    </div>
  );
}
