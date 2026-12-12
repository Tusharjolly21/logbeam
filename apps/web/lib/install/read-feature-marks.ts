import "server-only";
import type { Site } from "@logbeam/sites";
import { readCrawlerSetup } from "../crawlers/setup";
import { readLastSeen } from "../install-status";
import { readRevenueEmptyState } from "../revenue/read-readiness";
import { featureMarks, type FeatureMarks } from "./feature-marks";

/**
 * Reads what each feature has sent, all at once, from the same rows its report shows. Every page that shows the
 * install picker must pass these, or a working feature reads as not set up. Never throws: anything that cannot be
 * read just gets no mark.
 */
export async function readFeatureMarks(site: Pick<Site, "id" | "workspaceId" | "timezone">): Promise<FeatureMarks> {
  const [vitals, scroll, problems, identify, events, payments, crawlers, revenue] = await Promise.all([
    readLastSeen(site.id, "vitals"),
    readLastSeen(site.id, "scroll"),
    readLastSeen(site.id, "problem"),
    readLastSeen(site.id, "identify"),
    readLastSeen(site.id, "custom_events"),
    readLastSeen(site.id, "payments"),
    readCrawlerSetup(site),
    readRevenueEmptyState(site.id).catch((e) => {
      console.error("revenue setup read failed", e);
      return null;
    }),
  ]);
  return featureMarks({ vitals, scroll, problems, identify, events, payments, revenue, crawlers }, site.timezone);
}
