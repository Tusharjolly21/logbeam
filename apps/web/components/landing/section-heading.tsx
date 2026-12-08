import type { ReactNode } from "react";
import { Reveal } from "./reveal";

/** Kicker, headline and one line of lead text, centred, as every landing section opens. */
export function SectionHeading({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <Reveal className="mx-auto max-w-3xl text-center">
      <p className="text-sm font-semibold text-accent">{kicker}</p>
      <h2 className="mt-3 font-display text-[clamp(2rem,4.5vw,3.25rem)] font-semibold leading-[1.06] tracking-[-0.03em]">{title}</h2>
      {children && <p className="mx-auto mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-muted">{children}</p>}
    </Reveal>
  );
}
