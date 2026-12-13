import "server-only";
import type { User } from "@logbeam/auth";
import { notFound } from "next/navigation";
import { currentSession } from "../auth";
import { clickHouseClient } from "../clickhouse-client";
import { poolFor } from "../db";
import { isAdmin } from "./access";
import { DemoAdminReader } from "./demo-reader";
import { DemoAdminTraffic } from "./demo-traffic";
import { PostgresAdminReader } from "./postgres-reader";
import { ClickHouseAdminTraffic, type AdminTraffic } from "./traffic";
import type { AdminReader } from "./types";

/**
 * The signed-in admin, or a plain 404 for everyone else (signed out included), so the admin area does not even show
 * that it exists. Every admin page, layout and download calls this on the server.
 */
export async function requireAdmin(): Promise<User> {
  const session = await currentSession();
  if (!session || !isAdmin(session.user, process.env)) notFound();
  return session.user;
}

/** The signed-in admin, or null: for downloads, which answer a plain 404 Response instead of a page. */
export async function adminOrNull(): Promise<User | null> {
  const session = await currentSession();
  return session && isAdmin(session.user, process.env) ? session.user : null;
}

/** Whether the person signed in now may see the admin area: for the link in the sidebar. */
export async function viewerIsAdmin(): Promise<boolean> {
  return (await adminOrNull()) !== null;
}

/** Postgres when DATABASE_URL is set; made-up accounts in the demo. */
export function adminReader(env: NodeJS.ProcessEnv = process.env): AdminReader {
  if (env.DATABASE_URL)
    return new PostgresAdminReader(poolFor(env.DATABASE_URL));
  if (env.LOGBEAM_DEMO_DATA === "1") return new DemoAdminReader();
  throw new Error(
    "No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for made-up accounts)",
  );
}

/**
 * ClickHouse when CLICKHOUSE_URL is set (read-only, 15 s like the reports); made-up traffic for `siteIds` in the
 * demo.
 */
export function adminTraffic(
  siteIds: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): AdminTraffic {
  if (env.CLICKHOUSE_URL)
    return new ClickHouseAdminTraffic(
      clickHouseClient(env, { timeoutMs: 15_000, readonly: true }),
    );
  if (env.LOGBEAM_DEMO_DATA === "1") return new DemoAdminTraffic(siteIds);
  throw new Error(
    "No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data",
  );
}
