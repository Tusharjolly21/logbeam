import "server-only";
import { createLimiter, createPostgresLimiter } from "@logbeam/auth";
import { poolFor } from "../db";
import { mail } from "../mail";
import { SUPPORT_EMAIL } from "../marketing/company";
import { createContactService, type ContactService } from "./service";

export { CONTACT_ERRORS, type ContactResult } from "./service";

const HOUR = 3_600_000;
/** Messages per IP per hour: plenty for a person with a follow-up, too few to flood the inbox. */
const SENDS_PER_HOUR = 5;

const g = globalThis as { __logbeamContact?: ContactService };

/** The contact form's sender: the configured mailer, a Postgres rate limit (auth_rate_limits), in memory in demo mode. */
export function contact(env: NodeJS.ProcessEnv = process.env): ContactService {
  if (g.__logbeamContact) return g.__logbeamContact;
  const limiter = env.DATABASE_URL
    ? createPostgresLimiter(poolFor(env.DATABASE_URL), { name: "contact", max: SENDS_PER_HOUR, windowMs: HOUR })
    : createLimiter(Date.now, SENDS_PER_HOUR, HOUR);
  g.__logbeamContact = createContactService({ mailer: mail().mailer, limiter, to: env.LOGBEAM_CONTACT_EMAIL?.trim() || SUPPORT_EMAIL });
  return g.__logbeamContact;
}
