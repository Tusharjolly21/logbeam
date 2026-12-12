import type { ReactNode } from "react";
import type { IconName } from "@/lib/marketing/content";
import { Icon } from "../landing/icon";

/** The top of a company page (contact, about, pricing): its icon on a raised tile, a kicker, the headline and one lead line. */
export function PageIntro({ icon, kicker, title, children, center = false }: { icon: IconName; kicker: string; title: string; children: ReactNode; center?: boolean }) {
  return (
    <header className={center ? "mx-auto flex max-w-3xl flex-col items-center text-center" : "max-w-3xl"}>
      <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">
        <Icon name={icon} width={22} height={22} aria-hidden />
      </span>
      <p className="mt-6 text-sm font-semibold text-accent">{kicker}</p>
      <h1 className="mt-2 font-display text-[clamp(2.25rem,5vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.035em]">{title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">{children}</p>
    </header>
  );
}

/** The shell every company page shares: skip link target, width and spacing. Header and footer come from the page. */
export function CompanyMain({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
      {children}
    </main>
  );
}
