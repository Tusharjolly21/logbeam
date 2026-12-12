import Link from "next/link";
import { comparePath, COMPETITORS } from "@/lib/compare/competitors";
import { COMPARE_HUB, HUB_NAMED } from "@/lib/compare/seo";
import { FEATURES, featurePath } from "@/lib/features/pages";
import { NAV, SOURCE_PUBLIC, SOURCE_URL, type IconName } from "@/lib/marketing/content";
import { LAUNCH, launchCopy } from "@/lib/marketing/launch";
import { TOOLS_HUB } from "@/lib/tools/tool-page";
import { UTM_PAGE } from "@/lib/tools/utm-guide";
import { GLOSSARY_HUB } from "@/lib/glossary/terms";
import { Logo, LogoMark } from "../logo";
import { Icon } from "./icon";
import { Reveal } from "./reveal";

const LINK = "inline-flex items-center gap-2 transition-colors hover:text-accent";

/** The last call to action, then the footer with every link on the page. */
export function ClosingCta({ trialDays }: { trialDays: number }) {
  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[min(46vw,480px)] leading-none text-ink opacity-[0.03]">
        <LogoMark />
      </div>
      <Reveal className="relative mx-auto max-w-3xl px-5 text-center">
        <h2 className="font-display text-[clamp(2.25rem,5.5vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.035em]">
          Start seeing what works.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted">{launchCopy(undefined, trialDays).closingLine}</p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href={LAUNCH.href} className="btn btn-primary h-12 w-full rounded-full !px-7 text-[0.95rem] sm:w-auto">
            {LAUNCH.label}
          </Link>
          <Link href="/login" className="btn h-12 w-full rounded-full !px-7 text-[0.95rem] sm:w-auto">
            Sign in
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

export function SiteFooter() {
  const columns: { title: string; links: { href: string; label: string; icon: IconName }[] }[] = [
    { title: "Product", links: [...NAV.map((n) => ({ href: n.href, label: n.label, icon: n.icon })), { href: UTM_PAGE.path, label: "UTM builder", icon: "link" }, { href: TOOLS_HUB.path, label: "Free tools", icon: "settings" }, { href: GLOSSARY_HUB.path, label: "Glossary", icon: "note" }] },
    { title: "Features", links: FEATURES.map((f) => ({ href: featurePath(f), label: f.short, icon: f.icon })) },
    {
      title: "Company",
      links: [
        { href: "/about", label: "About", icon: "bulb" },
        { href: "/contact", label: "Contact", icon: "mail" },
        { href: LAUNCH.href, label: LAUNCH.label, icon: "arrow" },
        { href: "/login", label: "Sign in", icon: "enter" },
      ],
    },
    {
      title: "Compare",
      links: [
        ...COMPETITORS.slice(0, HUB_NAMED).map((c) => ({ href: comparePath(c), label: `vs ${c.name}`, icon: "layers" as const })),
        { href: COMPARE_HUB.path, label: "All comparisons", icon: "arrow" as const },
      ],
    },
    ...(SOURCE_PUBLIC ? [{ title: "Open source", links: [{ href: SOURCE_URL, label: "Source code", icon: "branch" as const }] }] : []),
    {
      title: "Legal",
      links: [
        { href: "/privacy", label: "Privacy", icon: "shield" },
        { href: "/terms", label: "Terms", icon: "file" },
        { href: "/refunds", label: "Refunds", icon: "coin" },
        { href: "/privacy#cookies", label: "No cookies", icon: "ban" },
      ],
    },
  ];
  return (
    <footer className="border-t border-line">
      <div className={`mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:grid-cols-2 ${SOURCE_PUBLIC ? "md:grid-cols-[1.5fr_repeat(6,1fr)]" : "md:grid-cols-[1.5fr_repeat(5,1fr)]"}`}>
        <div>
          <Logo href="/" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">Privacy-friendly web and product analytics.{SOURCE_PUBLIC && " Open source, or hosted by us."}</p>
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{c.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {c.links.map((l) => (
                <li key={l.href}>
                  {l.href.startsWith("/") ? (
                    <Link href={l.href} className={LINK}>
                      <Icon name={l.icon} className="text-muted" />
                      {l.label}
                    </Link>
                  ) : (
                    <a href={l.href} className={LINK} rel={l.href.startsWith("http") ? "noopener" : undefined}>
                      <Icon name={l.icon} className="text-muted" />
                      {l.label}
                      {l.href.startsWith("http") && <Icon name="external" width={12} height={12} className="text-muted" />}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 LogBeam.{SOURCE_PUBLIC && " MIT licensed."}</p>
          <Link href="/privacy#cookies" className="inline-flex items-center gap-1.5 transition-colors hover:text-ink">
            <Icon name="ban" width={13} height={13} aria-hidden />
            The LogBeam script sets no cookies.
          </Link>
        </div>
      </div>
    </footer>
  );
}
