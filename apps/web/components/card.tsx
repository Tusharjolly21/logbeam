import Link from "next/link";
import type { ReactNode } from "react";

export interface CardTab {
  label: string;
  href: string;
  active: boolean;
}

/** Report card with a title and optional link tabs. Tabs are links, so they work without JavaScript. */
export function Card({ title, tabs = [], children }: { title: string; tabs?: CardTab[]; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface-1 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {tabs.length > 1 && (
          <nav aria-label={`${title} breakdown`} className="flex flex-wrap gap-1 text-xs">
            {tabs.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                scroll={false}
                aria-current={t.active ? "true" : undefined}
                className={`rounded px-2 py-1 ${t.active ? "bg-accent/10 font-medium text-accent" : "text-muted hover:text-ink"}`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
      {children}
    </section>
  );
}
