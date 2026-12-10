import Link from "next/link";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { COMPARE_KEY } from "@/lib/dashboard/range-keys";
import { COMPARE_PARAM, type CompareMode } from "@/lib/stats/compare";
import { CompareIcon } from "./icons";
import { KeyLink } from "./key-link";

/**
 * Turns "compare with the previous period" on and off: a link to the same page with or without
 * `?compare=previous`, so it works without JavaScript and the choice survives range changes.
 * The X key does the same from anywhere on the page.
 */
export function CompareToggle({ mode, basePath, params }: { mode: CompareMode | null; basePath: string; params: SearchParams }) {
  const on = mode !== null;
  const title = `${on ? "Stop comparing with the previous period" : "Compare with the previous period"} (${COMPARE_KEY})`;
  const href = hrefWith(basePath, params, { [COMPARE_PARAM]: on ? null : "previous" });
  return (
    <>
    <KeyLink letter={COMPARE_KEY} href={href} />
    <Link
      href={href}
      scroll={false}
      aria-pressed={on}
      title={title}
      aria-label={title}
      className={`btn h-9 gap-2 !px-2.5 sm:!px-3 ${on ? "!bg-surface-2 text-ink" : "text-muted"}`}
    >
      <CompareIcon />
      <span className="hidden sm:inline">{on ? "Comparing" : "Compare"}</span>
    </Link>
    </>
  );
}
