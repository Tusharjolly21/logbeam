import { redirectLabel } from "@logbeam/oauth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConnectPair } from "@/components/app-mark";
import { Notice } from "@/components/card";
import { AssistantIcon } from "@/components/icons";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { oauth } from "@/lib/oauth";
import { sites } from "@/lib/sites";
import { AuthCard } from "../../auth-card";
import { ConsentForm } from "./consent-form";
import { pickParams } from "./params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect an app · LogBeam" };

/**
 * OAuth consent: where Claude.ai, Claude Desktop and other MCP clients send people to connect LogBeam.
 * Signs in first if needed, then asks which websites the app may see and what it may do.
 */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = pickParams((k) => raw[k]);
  const check = await oauth().checkAuthorize(params);
  if (!check.ok && "redirect" in check) redirect(check.redirect);
  if (!check.ok) {
    return (
      <AuthCard icon={<AssistantIcon />} title="This connection can't continue" subtitle="Nothing was shared.">
        <Notice tone="warning">{check.show}</Notice>
      </AuthCard>
    );
  }

  const session = await currentSession();
  if (!session) {
    const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined)).toString();
    redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${qs}`)}`);
  }
  confirmEmailFirst(session.user);
  const { user, workspace } = session;
  const list = await sites().list(workspace.id);
  const app = check.request.client.name;
  return (
    <AuthCard hero={<ConnectPair name={app} />} title={`Connect ${app} to LogBeam`} subtitle={`It will answer questions about ${workspace.name}'s websites as ${user.email}.`}>
      <p className="mb-5 text-xs leading-relaxed text-muted">
        After you allow it, you go back to <strong className="font-medium text-ink">{redirectLabel(check.request.redirectUri)}</strong>. The app chose the name &ldquo;{app}&rdquo; itself; only continue if you started this
        from that app. You can disconnect it any time under Settings, AI access.
      </p>
      {list.length === 0 ? (
        <Notice title="No websites yet">
          Add a website first, then connect again.{" "}
          <Link href="/sites/new" className="font-medium text-accent hover:underline">
            Add a website
          </Link>
        </Notice>
      ) : (
        <ConsentForm
          params={params}
          sites={list.map(({ id, name, domain }) => ({ id, name, domain }))}
          requested={check.request.requested}
          canWrite={workspace.role === "owner" || workspace.role === "admin"}
          appName={app}
        />
      )}
    </AuthCard>
  );
}
