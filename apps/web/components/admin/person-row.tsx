import type { ReactNode } from "react";
import { Avatar } from "../avatar";

/** A compact row for card lists: face, name and a muted line, and something at the end. */
export function PersonRow({ seed, title, line, end }: { seed: string; title: ReactNode; line: ReactNode; end?: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-3 py-2.5">
      <Avatar seed={seed} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted">{line}</span>
      </span>
      {end && <span className="shrink-0">{end}</span>}
    </li>
  );
}
