import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { IconTile } from "@/components/icon-tile";
import { AuthScene, AuthSun } from "@/components/auth-scene";
import { BranchIcon, ShieldIcon } from "@/components/icons";
import { AppTile } from "@/components/add-site-mark";
import { WorldGlobe } from "@/components/landing/world-globe";

const POINTS: readonly { text: string; icon: ReactNode }[] = [
  { text: "No cookies or stored ids in Private mode", icon: <ShieldIcon /> },
  { text: "Open source: self-host it or use the cloud", icon: <BranchIcon /> },
  { text: "Ask Claude questions about your traffic", icon: <BrandMark id="claude" size={15} /> },
];

/** `hero` sits above the title (the invitation card). Split layout for login and signup: the form on one side, a short statement of what LogBeam is on the other (large screens only). */
export interface AuthDetail {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}

export function AuthCard({ title, subtitle, children, hero, icon, details, look = "now" }: { title: string; subtitle: string; children: React.ReactNode; hero?: React.ReactNode; /** A line icon on a tile above the title, when there is no `hero`. */ icon?: React.ReactNode; details?: readonly AuthDetail[]; look?: "now" | "a" | "b" | "c" }) {
  const mark = icon && look !== "now" ? <AppTile size={56}><span className="[&>svg]:size-6 [&>svg]:stroke-[1.75]">{icon}</span></AppTile> : null;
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
        {look === "now" && (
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
        )}
        {look === "a" && (
          <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-[8%] w-[34rem] -translate-x-1/2" style={{ maskImage: "linear-gradient(to bottom, #000 30%, transparent 62%)", WebkitMaskImage: "linear-gradient(to bottom, #000 30%, transparent 62%)" }}>
              <WorldGlobe tone="blue" />
            </div>
            <div className="relative mt-40 rounded-[24px] border border-line bg-surface-1 p-6 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_12px_32px_-12px_rgb(0_0_0/0.25)]">
              {hero ? <div className="mb-6">{hero}</div> : mark && <div className="-mt-14 mb-4">{mark}</div>}
              <h1 className="font-display text-[1.6rem] font-medium leading-tight tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
              <div className="mt-6">{children}</div>
            </div>
          </div>
        )}
        {look === "b" && (
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
            <div className="rounded-[24px] border border-line bg-surface-1 p-6">
              {hero ? <div className="mb-6">{hero}</div> : mark}
              <h1 className="mt-5 font-display text-[1.6rem] font-medium leading-tight tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
              {details && (
                <ul className="mt-5 divide-y divide-line rounded-[16px] border border-line">
                  {details.map((d) => (
                    <li key={d.label} className="flex items-center gap-3 px-3.5 py-3 text-sm">
                      <IconTile size="sm">{d.icon}</IconTile>
                      <span className="flex-1 text-muted">{d.label}</span>
                      <span className="font-medium">{d.value}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-6">{children}</div>
            </div>
          </div>
        )}
        {look === "c" && (
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col py-6">
            <div className="relative h-72 overflow-hidden lg:hidden" style={{ maskImage: "linear-gradient(to bottom, #000 55%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, #000 55%, transparent)" }}>
              <div className="origin-top scale-[0.92]">
                <AuthScene />
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-center pt-2">
              {hero ? <div className="mb-6">{hero}</div> : mark}
              <h1 className="mt-5 font-display text-[1.75rem] font-medium leading-tight tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
              <div className="mt-7">{children}</div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
