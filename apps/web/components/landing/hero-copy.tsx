import Link from "next/link";
import { DEMO_LINK } from "@/lib/demo/public-demo";
import { HERO } from "@/lib/marketing/content";
import { LAUNCH, launchCopy } from "@/lib/marketing/launch";
import { CheckIcon, PlayIcon } from "../icons";
import { LogoMark } from "../logo";

const rise = (ms: number) => ({ ["--delay" as string]: `${ms}ms` });

/**
 * The hero's words: a quiet line naming the product, the headline in Inter 500 (not a heavy display
 * weight), the lead, two calls to action and three proof points.
 */
export function HeroCopy({ trialDays, align = "left" }: { trialDays: number; align?: "left" | "center" }) {
  const center = align === "center";
  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-xl"}>
      <p className={`anim-rise flex items-center gap-2 text-sm text-muted ${center ? "justify-center" : ""}`} style={rise(0)}>
        <LogoMark height="0.7em" />
        {HERO.eyebrow}
      </p>
      <h1 className="anim-rise mt-5 font-display text-[clamp(2.4rem,4.6vw,3.6rem)] font-medium leading-[1.04] tracking-[-0.032em]" style={rise(80)}>
        See which visits
        <br />
        <span className="text-muted">turn into revenue.</span>
      </h1>
      <p className={`anim-rise mt-5 text-[1.0625rem] leading-relaxed text-muted ${center ? "mx-auto max-w-2xl" : "max-w-lg"}`} style={rise(160)}>
        {HERO.lead}
      </p>
      <div className={`anim-rise mt-8 flex flex-col gap-3 sm:flex-row ${center ? "items-center justify-center" : ""}`} style={rise(240)}>
        <Link href={LAUNCH.href} className="btn btn-primary h-11 w-full whitespace-nowrap rounded-full !px-6 text-[0.9375rem] sm:w-auto">
          {launchCopy(undefined, trialDays).heroLabel}
        </Link>
        <Link href={DEMO_LINK} className="btn h-11 w-full whitespace-nowrap rounded-full !px-6 text-[0.9375rem] sm:w-auto">
          <PlayIcon width={14} height={14} /> Try the live demo
        </Link>
      </div>
      <ul className={`anim-rise mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted ${center ? "justify-center" : ""}`} style={rise(320)}>
        {HERO.proof.map((p) => (
          <li key={p} className="inline-flex items-center gap-1.5">
            <CheckIcon width={14} height={14} className="text-muted" strokeWidth={2} />
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}
