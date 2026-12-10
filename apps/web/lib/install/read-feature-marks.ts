import "server-only";
import type { Site } from "@logbeam/sites";
import { readCrawlerSetup } from "../crawlers/setup";
import { readLastSeen } from "../install-status";
import { readRevenueEmptyState } from "../revenue/read-readiness";
import { featureMarks, type FeatureMarks } from "./feature-marks";

/** Reads what each feature has sent, all at once. Never throws: anything that cannot be read just gets no mark. */
export async function readFeatureMarks(site: Pick<Site, "id" | "workspaceId" | "timezone">): Promise<FeatureMarks> {
  const [vitals, scroll, problems, identify, events, crawlers, revenue] = await Promise.all([
    readLastSeen(site.id, "vitals"),
    readLastSeen(site.id, "scroll"),
    readLastSeen(site.id, "problem"),
    readLastSeen(site.id, "identify"),
    readLastSeen(site.id, "custom_events"),
    readCrawlerSetup(site),
    readRevenueEmptyState(site.id).catch((e) => {
      console.error("revenue setup read failed", e);
      return null;
    }),
  ]);
  return featureMarks({ vitals, scroll, problems, identify, events, revenue, crawlers });
}
