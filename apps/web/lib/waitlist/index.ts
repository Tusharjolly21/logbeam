import "server-only";
import { createLimiter, createPostgresLimiter } from "@logbeam/auth";
import { DEFAULT_CATALOG } from "@logbeam/billing";
import { emailBaseUrl } from "../auth-emails";
import { emailLogo } from "../brand/files";
import { poolFor } from "../db";
import { mail } from "../mail";
import { welcomeEmail } from "./emails";
import { MemoryWaitlistStore } from "./memory-store";
import { PostgresWaitlistStore } from "./postgres-store";
import { createWaitlistService, type WaitlistService } from "./service";

export { joinErrorMessage } from "./service";
export type { JoinError, JoinResult } from "./types";

const HOUR = 3_600_000;
/** Joins per IP per hour. A shared office or school network can still sign up a class; a script cannot fill the list. */
const JOINS_PER_HOUR = 10;

const g = globalThis as { __logbeamWaitlist?: WaitlistService };

/** Postgres when DATABASE_URL is set (db/postgres/036_waitlist.sql); in memory in demo mode. */
export function waitlist(env: NodeJS.ProcessEnv = process.env): WaitlistService {
  if (g.__logbeamWaitlist) return g.__logbeamWaitlist;
  if (env.DATABASE_URL) {
    const db = poolFor(env.DATABASE_URL);
    g.__logbeamWaitlist = createWaitlistService({
      store: new PostgresWaitlistStore(db),
      limiter: createPostgresLimiter(db, { name: "waitlist", max: JOINS_PER_HOUR, windowMs: HOUR }),
    });
  } else if (env.LOGBEAM_DEMO_DATA === "1") {
    g.__logbeamWaitlist = createWaitlistService({ store: new MemoryWaitlistStore(), limiter: createLimiter(Date.now, JOINS_PER_HOUR, HOUR) });
  } else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamWaitlist;
}

/** The one email a new entry gets. Failures are logged, never shown: the address is on the list either way. */
export async function sendWelcome(to: string, leaveToken: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  try {
    const baseUrl = emailBaseUrl(env);
    const { mailer, replyTo } = mail();
    const message = welcomeEmail({ to, baseUrl, leaveToken, trialDays: DEFAULT_CATALOG.trial.days, logo: emailLogo(baseUrl) });
    const r = await mailer.send(replyTo ? { ...message, replyTo } : message);
    if (!r.ok) console.error(`[waitlist] welcome email not sent: ${r.error}: ${r.message}`);
  } catch (e) {
    console.error(`[waitlist] welcome email not sent: ${e instanceof Error ? e.message : String(e)}`);
  }
}
