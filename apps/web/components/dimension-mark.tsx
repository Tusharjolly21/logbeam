import type { ReactNode } from "react";
import { rowMark } from "@/lib/dashboard/marks";
import { rowIcon } from "@/lib/icons/resolve";
import { isChannel } from "@/lib/stats/channels";
import type { Dimension } from "@/lib/stats/dimensions";
import { ChannelGlyph } from "./channel-glyph";
import { GlobeIcon } from "./icons";
import { MarkTile } from "./mark-tile";

/** Dimensions whose empty value means "no referrer": shown as a globe, like "Direct / none" everywhere else. */
const SOURCES: ReadonlySet<Dimension> = new Set<Dimension>(["source", "ai_source", "utm_source"]);

/**
 * The small tile before a row label: the brand, browser, OS or device icon when there is one,
 * a channel's own outline, else a tinted globe tile, a plain globe for direct traffic, else nothing (pages, countries). Shared by every list of dimension values,
 * so the overview panels and the drawers look the same.
 */
export function dimensionMark(dimension: Dimension, key: string, { remote }: { remote: boolean }): ReactNode {
  if (dimension === "channel") return isChannel(key) ? <ChannelGlyph id={key} /> : null;
  if (key === "" && SOURCES.has(dimension)) return <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />;
  const mark = rowMark(dimension, key);
  const icon = rowIcon(dimension, key, { remote });
  return mark || icon ? <MarkTile mark={mark} icon={icon} /> : null;
}
