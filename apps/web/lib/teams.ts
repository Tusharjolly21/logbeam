import "server-only";
import type { TeamService } from "@logbeam/auth";
import { auth } from "./auth";
import { emailBaseUrl } from "./auth-emails";
import { seatLimit } from "./billing";
import { poolFor } from "./db";
import { mail } from "./mail";
import { createInviteNotifier } from "./team-emails";
import { createTeams } from "./teams-core";

// One service per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamTeams?: TeamService };

/** Invitations and member management for the signed-in user's workspace. */
export function teams(): TeamService {
  if (!g.__logbeamTeams) {
    const { store, teamStore } = auth();
    const { mailer, replyTo } = mail();
    g.__logbeamTeams = createTeams({
      store: teamStore,
      accounts: store,
      seats: { seatLimit },
      notifier: createInviteNotifier({ mailer, replyTo, baseUrl: () => emailBaseUrl(process.env) }),
      db: process.env.DATABASE_URL ? poolFor(process.env.DATABASE_URL) : undefined,
    });
  }
  return g.__logbeamTeams;
}
