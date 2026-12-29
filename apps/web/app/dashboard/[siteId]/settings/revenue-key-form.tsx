import { ServerKeyRow, type ServerKeyView } from "@/components/settings/server-key-row";
import { revokeRevenueKey, rotateRevenueKey } from "./revenue-actions";

/** The revenue API's server key row. */
export function RevenueKeyRow({ siteId, existing, canEdit }: { siteId: string; existing: ServerKeyView | null; canEdit: boolean }) {
  return (
    <ServerKeyRow
      siteId={siteId}
      existing={existing}
      canEdit={canEdit}
      rotate={rotateRevenueKey}
      revoke={revokeRevenueKey}
      emptyHint="Only needed when your own server sends the sales"
      envName="LOGBEAM_REVENUE_KEY"
      removeText="Sales your server sends with it stop being accepted within a minute, until you add a new key. Sales already recorded stay."
      stopsWithin="a minute"
      prefixLength={11}
    />
  );
}
