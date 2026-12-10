import type { ReactNode } from "react";
import { SectionTitle } from "./section-title";
import type { Tone } from "@/lib/dashboard/marks";
import { Segmented } from "./segmented";

export interface CardTab {
  label: string;
  href: string;
  active: boolean;
}

/** Report card with a title, optional link tabs and an optional line of help text. Tabs are links, so they work without JavaScript. */
export function Card({
  title,
  tabs = [],
  hint,
  icon,
  tone,
  action,
  children,
}: {
  title: string;
  tabs?: CardTab[];
  hint?: ReactNode;
  /** A small control at the top right, beside the title (the share button). */
  action?: ReactNode;
  /** A line icon on a tile before the title, tinted with `tone` when given. */
  icon?: ReactNode;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        {icon ? (
          <SectionTitle icon={icon} tone={tone}>
            {title}
          </SectionTitle>
        ) : (
          <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
        )}
        {action && <div className="-my-1 -mr-1.5 flex shrink-0 items-center">{action}</div>}
      </div>
      {tabs.length > 1 && (
        <div className="mt-3">
          <Segmented label={`${title} breakdown`} items={tabs.map((t) => ({ key: t.href, label: t.label, href: t.href }))} value={tabs.find((t) => t.active)?.href ?? ""} />
        </div>
      )}
      {hint && <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>}
      {children}
    </section>
  );
}

/** Centered message for a card with nothing to show. Say what is missing and, when there is one, what to do about it. */
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {icon && <span className="icon-tile mb-3 flex size-10 items-center justify-center rounded-xl">{icon}</span>}
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Error panel for a page whose data could not be loaded. */
export function ErrorPanel({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="card border-critical/30 p-8 text-center text-sm text-critical">
      {children}
    </div>
  );
}

/** Inline notice with a tone. Used for success, warning and failure messages above a page's content. */
export function Notice({ tone = "info", title, children, role = "status" }: { tone?: "info" | "good" | "warning" | "critical"; title?: string; children?: ReactNode; role?: "status" | "alert" }) {
  const toneClass = {
    info: "border-line bg-surface-1 shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
    good: "border-good/30 bg-good/5",
    warning: "border-warning/35 bg-warning/10",
    critical: "border-critical/35 bg-critical/10",
  }[tone];
  return (
    <div role={role} className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed ${toneClass}`}>
      {title && <span className="font-medium">{title} </span>}
      <span className="text-muted">{children}</span>
    </div>
  );
}
