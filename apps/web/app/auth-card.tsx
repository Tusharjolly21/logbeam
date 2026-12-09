import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { AppTile } from "@/components/add-site-mark";
import { IconTile } from "@/components/icon-tile";
import { WorldGlobe } from "@/components/landing/world-globe";
import { AuthScene, AuthSun } from "@/components/auth-scene";
import { BranchIcon, CoinIcon, ShieldIcon } from "@/components/icons";
import { SOURCE_PUBLIC } from "@/lib/marketing/content";

const POINTS: readonly { text: string; icon: ReactNode }[] = [
  { text: "No cookies or stored ids in Private mode", icon: <ShieldIcon /> },
  SOURCE_PUBLIC
    ? { text: "Open source: self-host it or use the cloud", icon: <BranchIcon /> }
    : { text: "Revenue per source from Stripe, Dodo or Polar", icon: <CoinIcon /> },
  { text: "Ask Claude questions about your traffic", icon: <BrandMark id="claude" size={15} /> },
];

/** Shows the globe's upper half behind the card, fading out before the card's top edge. */
const GLOBE_FADE = "linear-gradient(to bottom, #000 28%, transparent 54%)";

/**
 * The frame of the sign-in screens (log in, sign up, passwords, email links, invitations, OAuth).
 * Split layout on large screens: a short statement of what LogBeam is on the left, the card on the
 * right. The card rests on the dotted globe rising behind it, as on the landing page, so the screen
 * is never a lone title on an empty page. `icon` sits on a dark app-icon tile on the card's top edge;
 * `hero` (the invitation and connect cards) opens the card instead.
 */
export function AuthCard({ title, subtitle, children, hero, icon }: { title: string; subtitle: string; children: React.ReactNode; hero?: React.ReactNode; /** A line icon for the tile on the card's edge, when there is no `hero`. */ icon?: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface-1/60 p-12 lg:flex">
        <AuthSun />
        <div className="relative">
          <Logo href="/" size="lg" />
        </div>
        <div className="relative max-w-[34rem] py-10 [@media(max-height:820px)]:py-6">
          <h2 className="font-display text-[2.6rem] font-semibold leading-[1.08] tracking-tight">Analytics that stays out of your way.</h2>
          <p className="mt-4 text-base leading-relaxed text-muted [@media(max-height:820px)]:hidden">Visitors, sources, goals and funnels on one fast page, without the consent banner.</p>
          <div className="mt-10 [@media(max-height:820px)]:mt-7">
            <AuthScene />
          </div>
        </div>
        <ul className="relative space-y-2 text-sm text-muted [@media(max-height:820px)]:hidden">
          {POINTS.map((p) => (
            <li key={p.text} className="flex items-center gap-3">
              <IconTile size="sm">{p.icon}</IconTile>
              {p.text}
            </li>
          ))}
        </ul>
      </aside>
      <section className="relative flex min-h-screen flex-col overflow-x-clip px-5 py-6 sm:px-10">
        <div className="relative z-10 flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <Logo href="/" />
          </div>
          <ThemeToggle />
        </div>
        <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-10 pt-4">
          <div className="relative">
            <div aria-hidden className="anim-rise pointer-events-none absolute left-1/2 top-0 w-[34rem] -translate-x-1/2 [--delay:120ms]" style={{ maskImage: GLOBE_FADE, WebkitMaskImage: GLOBE_FADE }}>
              <WorldGlobe tone="blue" />
            </div>
            <div className="anim-rise relative mt-40 rounded-[24px] border border-line bg-surface-1 p-6 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_16px_40px_-16px_rgb(0_0_0/0.28)] [--delay:60ms] sm:p-7">
              {hero ? (
                <div className="mb-6">{hero}</div>
              ) : (
                icon && (
                  <div className="-mt-14 mb-4">
                    <AppTile size={56} className="[&_svg]:size-6">
                      {icon}
                    </AppTile>
                  </div>
                )
              )}
              <h1 className="font-display text-[1.6rem] font-medium leading-tight tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
              <div className="mt-6">{children}</div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
