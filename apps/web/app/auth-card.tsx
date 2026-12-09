import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { IconTile } from "@/components/icon-tile";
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

/** `hero` sits above the title (the invitation card). Split layout for login and signup: the form on one side, a short statement of what LogBeam is on the other (large screens only). */
export function AuthCard({ title, subtitle, children, hero, icon }: { title: string; subtitle: string; children: React.ReactNode; hero?: React.ReactNode; /** A line icon on a tile above the title, when there is no `hero`. */ icon?: React.ReactNode }) {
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
      <section className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <Logo href="/" />
          </div>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {hero ? (
            <div className="mb-8">{hero}</div>
          ) : (
            icon && (
              <IconTile size="lg" tone="accent" className="mb-5">
                {icon}
              </IconTile>
            )
          )}
          <h1 className="font-display text-[1.9rem] font-semibold leading-tight tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  );
}
