import { accessLevelOf, isActive } from "@logbeam/access-tokens";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/app-header";
import { HelpIcon, KeyIcon, PlusIcon, TerminalIcon } from "@/components/icons";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { LogoStack } from "@/components/settings/logo-stack";
import { RowTile, SettingsGroup, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { PageHeader } from "@/components/shell/page-header";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { ACCESS_CHOICES, accessLabel, EXPIRY_CHOICES, mcpUrl, notesApiUrl } from "@/lib/mcp-core";
import { sites } from "@/lib/sites";
import { oauth } from "@/lib/oauth";
import { ConnectGuide, CreateTokenForm, RevokeMenu } from "./token-forms";
import { ConnectedApps } from "./connected-apps";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI access · LogBeam" };

const DAY = 86_400_000;
const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function lastUsed(at: Date | null, now: Date): string {
  if (!at) return "Never";
  const days = Math.floor((now.getTime() - at.getTime()) / DAY);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

/** The apps that connect by signing in, shown as logos. */
const APP_MARKS = [
  { name: "Claude", mark: "claude" },
  { name: "Cursor", mark: "cursor" },
  { name: "Any MCP client", mark: "mcp" },
] as const;

/** What tokens can and cannot do, so nobody has to guess. */
const RULES = [
  "A token only sees the websites you pick for it",
  "No token can delete or edit anything, whatever it can do",
  "Goals, funnels and notes a token adds look like any others, and you can delete them on the dashboard",
  "A token that adds things only works while the person who made it is an owner or admin",
  "A token stops working when it expires, when it is revoked, or when the person who made it leaves",
];

export default async function AiAccessPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  confirmEmailFirst(session.user);
  const { user, workspace } = session;
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [allSites, tokens, allConnections] = await Promise.all([
    sites().list(workspace.id),
    canManage ? accessTokens().list(workspace.id) : Promise.resolve([]),
    oauth().listConnections(workspace.id),
  ]);
  // Owners and admins see every connected app; everyone else sees the ones they connected.
  const connections = canManage ? allConnections : allConnections.filter((c) => c.userId === user.id);
  const siteName = new Map(allSites.map((s) => [s.id, s.name]));
  const now = new Date();
  const active = tokens.filter((t) => isActive(t, now));
  const endpoints = { mcpUrl: mcpUrl(), notesUrl: notesApiUrl() };
  const apps = <ConnectedApps connections={connections} mcpUrl={endpoints.mcpUrl} userId={user.id} siteName={siteName} lastUsed={(at) => lastUsed(at, now)} />;

  const tokenRows = tokens.map((t) => {
    const live = isActive(t, now);
    const level = accessLevelOf(t.scopes);
    return (
      <div key={t.id} className={live ? undefined : "opacity-60"}>
        <SettingsRow
          compact
          icon={<RowTile><KeyIcon width={16} height={16} /></RowTile>}
          title={<span className="block truncate">{t.name}</span>}
          hint={
            <span className="block truncate">
              <span className="sm:hidden">{accessLabel(t.scopes)} · </span>
              <code className="font-mono">{t.displayPrefix}…</code> · {t.siteIds.map((id) => siteName.get(id) ?? "Deleted website").join(", ")} · Last used {lastUsed(t.lastUsedAt, now).toLowerCase()} ·{" "}
              {t.expiresAt ? `expires ${date.format(t.expiresAt)}` : "never expires"}
            </span>
          }
          control={
            <>
              <span className="hidden sm:inline-flex">
                <AccessChip label={accessLabel(t.scopes)} adds={level !== null && level !== "read"} />
              </span>
              {live ? <RevokeMenu tokenId={t.id} name={t.name} /> : <StatusPill tone="off">{t.revokedAt ? "Revoked" : "Expired"}</StatusPill>}
            </>
          }
        />
      </div>
    );
  });

  return (
    <WorkspaceShell email={user.email} width="max-w-3xl">
      <PageHeader title="AI access">Ask Claude, Cursor or Codex about your traffic, or add chart notes from your deploys. Nothing an AI can do here deletes data.</PageHeader>

      <div className="space-y-7 pb-4">
        <SettingsGroup
          title="Connect by signing in"
          hint={<span className="flex items-center gap-2">No token needed <LogoStack label="Works with" marks={APP_MARKS} /></span>}
          footer="In Claude.ai or Claude Desktop, open Customize, Connectors, + Add, Add custom connector, and paste the address. Claude asks you to sign in to LogBeam and pick the websites."
        >
          {apps}
        </SettingsGroup>

        {!canManage ? (
          <SettingsGroup title="Tokens">
            <SettingsRow icon={<RowTile><KeyIcon width={16} height={16} /></RowTile>} title="Owners and admins make tokens" hint={`Ask an owner or admin of ${workspace.name} for one, or connect Claude above by signing in.`} />
          </SettingsGroup>
        ) : (
          <>
            <SettingsGroup
              title="Tokens"
              hint={active.length > 0 ? `${active.length} active · newest first` : "For tools that take a token instead of a sign-in"}
              footer="Revoking is immediate: the next request with the token fails."
            >
              {tokenRows}
              {allSites.length === 0 ? (
                <SettingsRow
                  icon={<RowTile><PlusIcon width={16} height={16} /></RowTile>}
                  title="New token"
                  hint="Add a website first, then make a token for it."
                  control={
                    <Link href="/sites/new" className="btn btn-sm">
                      Add a website
                    </Link>
                  }
                />
              ) : (
                <DisclosureRow
                  icon={<RowTile><PlusIcon width={16} height={16} /></RowTile>}
                  title="New token"
                  hint="Read only, read and add, or notes only, for the websites you pick"
                  label="New token"
                  defaultOpen={tokens.length === 0}
                >
                  <CreateTokenForm sites={allSites.map(({ id, name, domain }) => ({ id, name, domain }))} expiryChoices={EXPIRY_CHOICES} accessChoices={ACCESS_CHOICES} {...endpoints} />
                </DisclosureRow>
              )}
            </SettingsGroup>

            <SettingsGroup title="Help">
              <DisclosureRow icon={<RowTile><TerminalIcon width={16} height={16} /></RowTile>} title="Use a token in your tool" hint="Claude Code, Cursor, other MCP clients, or a deploy pipeline" label="Show steps">
                <ConnectGuide {...endpoints} />
              </DisclosureRow>
              <DisclosureRow icon={<RowTile><HelpIcon width={16} height={16} /></RowTile>} title="What a token can and cannot do" hint="It never deletes or edits anything" label="Read">
                <ul className="space-y-2 text-xs leading-relaxed text-muted">
                  {RULES.map((r) => (
                    <li key={r} className="flex gap-2">
                      <span className="mt-[0.45rem] size-1 shrink-0 rounded-full bg-current opacity-60" aria-hidden />
                      {r}
                    </li>
                  ))}
                </ul>
              </DisclosureRow>
            </SettingsGroup>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}

/** What a token may do, as a quiet chip; one that can add things says so with a small plus. */
function AccessChip({ label, adds }: { label: string; adds: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-[var(--surface-2)] px-2.5 py-1 text-xs text-muted">
      {adds && <PlusIcon width={11} height={11} aria-hidden />}
      {label}
    </span>
  );
}
