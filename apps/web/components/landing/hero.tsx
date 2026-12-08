import Link from "next/link";
import { HERO } from "@/lib/marketing/content";
import { CheckIcon } from "../icons";
import { HeroShowcase } from "./hero-showcase";

const rise = (ms: number) => ({ ["--delay" as string]: `${ms}ms` });

/** Headline, the two calls to action, three proof points, then the live product. */
export function Hero({ trialDays }: { trialDays: number }) {
  return (
    <section className="relative overflow-hidden pb-10 pt-12 sm:pt-20">
      <div className="mx-auto max-w-4xl px-5 text-center">
        <p className="anim-rise chip mx-auto !px-3 !py-1" style={rise(0)}>
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
          {HERO.eyebrow}
        </p>
        <h1 className="anim-rise mt-6 font-display text-[clamp(2.5rem,7vw,4.75rem)] font-semibold leading-[1.02] tracking-[-0.035em]" style={rise(80)}>
          See which visits
          <br />
          <span className="text-muted">turn into revenue.</span>
        </h1>
        <p className="anim-rise mx-auto mt-6 max-w-2xl text-[1.0625rem] leading-relaxed text-muted sm:text-lg" style={rise(160)}>
          {HERO.lead}
        </p>
        <div className="anim-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" style={rise(240)}>
          <Link href="/signup" className="btn btn-primary h-12 w-full rounded-full !px-7 text-[0.95rem] sm:w-auto">
            Start your {trialDays}-day free trial
          </Link>
          <a href="#features" className="btn h-12 w-full rounded-full !px-7 text-[0.95rem] sm:w-auto">
            See what it does
          </a>
        </div>
        <ul className="anim-rise mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted" style={rise(320)}>
          {HERO.proof.map((p) => (
            <li key={p} className="inline-flex items-center gap-1.5">
              <CheckIcon width={14} height={14} className="text-good" strokeWidth={2} />
              {p}
            </li>
          ))}
        </ul>
      </div>
      <HeroShowcase />
    </section>
  );
}
