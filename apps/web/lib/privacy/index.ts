import "server-only";
import { demoEvents } from "../stats/demo";
import { ClickHousePrivacy } from "./clickhouse";
import { MemoryPrivacy } from "./memory";
import type { PrivacyStore } from "./types";

export { deleteSubject, exportSubject, parseSubject } from "./service";
export type { DeleteCounts, Subject } from "./types";

const g = globalThis as unknown as { __logbeamPrivacy?: PrivacyStore };

/** ClickHouse when CLICKHOUSE_URL is set (a user with the ALTER DELETE grant), demo data when LOGBEAM_DEMO_DATA=1. */
export function privacyStore(env: NodeJS.ProcessEnv = process.env): PrivacyStore {
  if (!g.__logbeamPrivacy) {
    if (env.CLICKHOUSE_URL) g.__logbeamPrivacy = ClickHousePrivacy.fromEnv(env);
    else if (env.LOGBEAM_DEMO_DATA === "1") {
      const inner = new MemoryPrivacy(demoEvents("demo"));
      g.__logbeamPrivacy = {
        scope: (_s, subject) => inner.scope("demo", subject),
        events: (_s, scope, limit) => inner.events("demo", scope, limit),
        traits: (_s, scope) => inner.traits("demo", scope),
        delete: (_s, scope) => inner.delete("demo", scope),
      };
    } else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  }
  return g.__logbeamPrivacy;
}
