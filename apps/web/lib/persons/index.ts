import "server-only";
import { createMemoryRateLimiter } from "@logbeam/mcp";
import { withPublicDemo } from "../demo/public-demo";
import { accessTokens } from "../mcp";
import { createAuthenticator } from "../mcp-core";
import { demoEvents } from "../stats/demo";
import { createPersonsApi } from "./api";
import { withDemoIdentities } from "./demo";
import { ClickHousePersons } from "./clickhouse";
import { MemoryPersons } from "./memory";
import type { PersonStore } from "./types";

export type { Person, PersonEvent, PersonStore, PersonSummary } from "./types";

type Handler = (req: Request, personId?: string) => Promise<Response>;
const g = globalThis as unknown as { __logbeamPersons?: PersonStore; __logbeamPersonsApi?: Handler };

/** Demo mode: every site reads the same generated data. */
function demoPersons(inner: PersonStore): PersonStore {
  return {
    list: (_s, o) => inner.list("demo", o),
    get: (_s, p) => inner.get("demo", p),
    events: (_s, p, l, o) => inner.events("demo", p, l, o),
    personOf: (_s, v) => inner.personOf("demo", v),
    traitsOf: (_s, ids, keys) => inner.traitsOf("demo", ids, keys),
  };
}

/** ClickHouse when CLICKHOUSE_URL is set (apply db/clickhouse/005_persons.sql), sample data when LOGBEAM_DEMO_DATA=1. */
export function personStore(env: NodeJS.ProcessEnv = process.env): PersonStore {
  if (!g.__logbeamPersons) {
    const sample = () => new MemoryPersons(withDemoIdentities(demoEvents("demo")));
    if (env.CLICKHOUSE_URL) g.__logbeamPersons = withPublicDemo<PersonStore>(ClickHousePersons.fromEnv(env), sample, env);
    else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamPersons = demoPersons(sample());
    else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  }
  return g.__logbeamPersons;
}

/** /api/v1/persons. 600 requests an hour per token, like the stats API. */
export function personsApi(): Handler {
  if (!g.__logbeamPersonsApi) {
    g.__logbeamPersonsApi = createPersonsApi({ auth: createAuthenticator(accessTokens()), store: personStore(), limiter: createMemoryRateLimiter(600, 3_600_000) });
  }
  return g.__logbeamPersonsApi;
}
