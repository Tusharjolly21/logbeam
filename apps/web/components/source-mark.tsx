import { rowMark } from "@/lib/dashboard/marks";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { iconTarget, iconUrl } from "@/lib/icons/resolve";
import { GlobeIcon } from "./icons";
import { MarkTile } from "./mark-tile";

/** Icon for where a visitor came from: the site's favicon, a letter tile if it has none, a globe for direct visits. */
export function SourceMark({ referrer }: { referrer: string }) {
  if (!referrer)
    return <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />;
  const target = remoteIconsEnabled() ? iconTarget("source", referrer) : null;
  return (
    <MarkTile
      mark={rowMark("source", referrer)}
      src={target ? iconUrl(target) : undefined}
    />
  );
}
