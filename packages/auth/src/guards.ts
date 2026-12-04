import type { createAuthService } from "./service";
import type { User, Workspace } from "./types";

export interface GuardOptions {
  service: ReturnType<typeof createAuthService>;
  /** Reads the session cookie value in the host framework (Next.js: cookies().get("lb_session")?.value). */
  getToken: () => Promise<string | undefined> | string | undefined;
  /** Must not return: in Next.js this is redirect("/login"). */
  redirectToLogin: () => never;
}

export function createGuards({ service, getToken, redirectToLogin }: GuardOptions) {
  const session = async () => service.resolveSession(await getToken());
  return {
    async currentUser(): Promise<User | null> { return (await session())?.user ?? null; },
    async requireUser(): Promise<User> { const s = await session(); return s ? s.user : redirectToLogin(); },
    async getCurrentWorkspace(): Promise<Workspace> { const s = await session(); return s ? s.workspace : redirectToLogin(); },
  };
}
