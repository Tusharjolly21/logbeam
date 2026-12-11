import Link from "next/link";
import { Icon } from "@/components/landing/icon";
import { TOOLS } from "@/lib/tools/catalog";

/** The /tools hub's grid: one card per free tool, each with its own icon. */
export function ToolsIndex() {
  return (
    <ul className="mt-10 grid gap-4 sm:grid-cols-2">
      {TOOLS.map((t) => (
        <li key={t.path}>
          <Link href={t.path} className="card group flex h-full flex-col p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface-1 text-ink">
              <Icon name={t.icon} width={18} height={18} aria-hidden />
            </span>
            <span className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">{t.label}</span>
            <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">{t.blurb}</span>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-accent">
              Open the tool
              <Icon name="arrow" width={14} height={14} aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
