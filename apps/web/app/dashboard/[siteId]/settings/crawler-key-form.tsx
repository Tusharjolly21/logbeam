import { ServerKeyRow, type ServerKeyView } from "@/components/settings/server-key-row";
import { revokeCrawlerKey, rotateCrawlerKey } from "./crawler-actions";

/** The crawler endpoint's server key row. */
export function CrawlerKeyRow({ siteId, existing, canEdit }: { siteId: string; existing: ServerKeyView | null; canEdit: boolean }) {
  return (
    <ServerKeyRow
      siteId={siteId}
      existing={existing}
      canEdit={canEdit}
      rotate={rotateCrawlerKey}
      revoke={revokeCrawlerKey}
      emptyHint="Your server uses it to report crawler visits"
      envName="LOGBEAM_CRAWLER_KEY"
      removeText="Your server stops being able to send AI crawler visits within an hour. Crawler visits already recorded stay."
      stopsWithin="an hour"
      prefixLength={13}
    />
  );
}
