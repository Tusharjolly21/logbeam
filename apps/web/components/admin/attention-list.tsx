import Link from "next/link";
import type { AttentionItem } from "@/lib/admin/overview";
import { AlertIcon, ArrowRightIcon, CheckIcon, ClockIcon, TimerIcon } from "../icons";

const LOOK = {
  bad: { icon: AlertIcon, tile: "border-critical/25 bg-critical/10 text-critical" },
  busy: { icon: TimerIcon, tile: "border-accent/25 bg-accent/10 text-accent" },
  waiting: { icon: ClockIcon, tile: "border-warning/30 bg-warning/10 text-warning" },
} as const;

/** What needs a look today, each a row that opens the list behind it. A calm line when nothing does. */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  if (items.length === 0)
    return (
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-[var(--surface-2)] px-4 py-5 text-sm">
        <span className="flex size-8 items-center justify-center rounded-full border border-good/25 bg-good/10 text-good" aria-hidden>
          <CheckIcon width={15} height={15} />
        </span>
        <span>
          <span className="font-medium">All calm.</span> <span className="text-muted">No failing payments, trials ending or stuck sign-ups.</span>
        </span>
      </div>
    );
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {items.map((it) => {
        const { icon: Icon, tile } = LOOK[it.tone];
        return (
          <li key={it.key}>
            <Link href={it.href} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-[var(--surface-2)]">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] border ${tile}`} aria-hidden>
                <Icon width={15} height={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{it.title}</span>
                <span className="block truncate text-xs text-muted">{it.detail}</span>
              </span>
              <ArrowRightIcon width={14} height={14} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
