import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { IconTile } from "@/components/icon-tile";
import { BranchIcon, ShieldIcon } from "@/components/icons";

const POINTS: readonly { text: string; icon: ReactNode }[] = [
  { text: "No cookies or stored ids in Private mode", icon: <ShieldIcon /> },
  { text: "Open source: self-host it or use the cloud", icon: <BranchIcon /> },
  { text: "Ask Claude questions about your traffic", icon: <BrandMark id="claude" size={15} /> },
];

/** A calm sample of the product: a beam line rising over faint gridlines. Decorative. */
function BeamArt() {
  return (
    <svg viewBox="0 0 420 180" className="w-full" aria-hidden>
      <defs>
        <linearGradient id="auth-line" x1="0" x2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
        <linearGradient id="auth-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[30, 75, 120, 165].map((y) => (
        <line key={y} x1="0" x2="420" y1={y} y2={y} stroke="var(--grid)" />
      ))}
      <path d="M0 140C40 134 62 110 100 112S160 142 200 104 262 70 300 84 360 36 420 22V180H0Z" fill="url(#auth-area)" className="anim-fade" />
      <path d="M0 140C40 134 62 110 100 112S160 142 200 104 262 70 300 84 360 36 420 22" pathLength={1} fill="none" stroke="url(#auth-line)" strokeWidth="3" strokeLinecap="round" className="anim-line" />
    </svg>
  );
}

/** `hero` sits above the title (the invitation card). Split layout for login and signup: the form on one side, a short statement of what LogBeam is on the other (large screens only). */
export function AuthCard({ title, subtitle, children, hero, icon }: { title: string; subtitle: string; children: React.ReactNode; hero?: React.ReactNode; /** A line icon on a tile above the title, when there is no `hero`. */ icon?: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface-1/60 p-12 lg:flex">
        <Logo href="/" size="lg" />
        <div className="max-w-md">
          <h2 className="font-display text-[2.6rem] font-semibold leading-[1.08] tracking-tight">Analytics that stays out of your way.</h2>
          <p className="mt-4 text-base leading-relaxed text-muted">Visitors, sources, goals and funnels on one fast page, without the consent banner.</p>
          <div className="mt-10 card overflow-hidden px-5 pb-0 pt-5">
            <BeamArt />
          </div>
        </div>
        <ul className="space-y-2 text-sm text-muted">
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
