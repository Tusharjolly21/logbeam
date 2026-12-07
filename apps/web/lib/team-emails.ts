import type { InviteNotifier } from "@logbeam/auth";
import { renderEmail } from "@logbeam/mailer";
import { createSender, resolveBaseUrl, tokenLink, type AuthEmailDeps } from "./auth-emails";
import { emailLogo } from "./brand/files";

const ROLE_WORDS = { admin: "an admin", viewer: "a viewer" } as const;

/** The invitation email, sent through any Mailer. The link opens /invite, which asks before joining. */
export function createInviteNotifier(deps: AuthEmailDeps): InviteNotifier {
  const send = createSender(deps);
  return {
    async invite(e, token) {
      const days = Math.max(1, Math.round((e.expiresAt.getTime() - Date.now()) / 86_400_000));
      const body = renderEmail({
        heading: `Join ${e.workspaceName} on LogBeam`,
        paragraphs: [
          `${e.invitedBy.email} invited you to ${e.workspaceName} as ${ROLE_WORDS[e.role]}.`,
          "LogBeam is privacy-friendly website analytics. Accept to see the workspace's sites and reports.",
        ],
        action: { label: "Accept invitation", url: tokenLink(deps.baseUrl, "/invite", token) },
        footnote: `The link works once, only for ${e.to}, and expires in ${days} day${days === 1 ? "" : "s"}. If you were not expecting this, ignore this email.`,
        logo: emailLogo(resolveBaseUrl(deps.baseUrl)),
      });
      await send({ to: e.to, subject: `${e.invitedBy.email} invited you to ${e.workspaceName} on LogBeam`, category: "team_invite", ...body });
    },
  };
}
