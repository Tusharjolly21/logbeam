import { rowMark } from "@/lib/dashboard/marks";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { rowIcon } from "@/lib/icons/resolve";
import { GlobeIcon } from "./icons";
import { MarkTile } from "./mark-tile";

/** Icon for where a visitor came from: a bundled logo, else the site's favicon, else a tinted globe; a plain globe for direct visits. */
export function SourceMark({ referrer }: { referrer: string }) {
  if (!referrer)
    return <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />;
  return (
    <MarkTile
      mark={rowMark("source", referrer)}
      icon={rowIcon("source", referrer, { remote: remoteIconsEnabled() })}
    />
  );
}
