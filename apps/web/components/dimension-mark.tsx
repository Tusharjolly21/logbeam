import type { ReactNode } from "react";
import { rowMark } from "@/lib/dashboard/marks";
import { rowIcon } from "@/lib/icons/resolve";
import type { Dimension } from "@/lib/stats/dimensions";
import { MarkTile } from "./mark-tile";

/**
 * The small tile before a row label: the brand, browser, OS or device icon when there is one,
 * else a letter tile, else nothing (pages, countries). Shared by every list of dimension values,
 * so the overview panels and the drawers look the same.
 */
export function dimensionMark(dimension: Dimension, key: string, { remote }: { remote: boolean }): ReactNode {
  const letter = rowMark(dimension, key);
  const icon = rowIcon(dimension, key, { remote });
  return letter || icon ? <MarkTile mark={letter} icon={icon} /> : null;
}
