import { accessLevelOf, isActive } from "@logbeam/access-tokens";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader, PageContainer } from "@/components/app-header";
import { EmptyState, Notice } from "@/components/card";
import { ClockIcon, HelpIcon, KeyIcon, NoteIcon, PlusIcon, PulseIcon, SparkleIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { Kpi } from "@/components/kpi";
import { SettingsTabs } from "@/components/settings-tabs";
import { WorkspaceTile } from "@/components/team/avatars";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { ACCESS_CHOICES, accessLabel, canAdd, EXPIRY_CHOICES, mcpUrl, notesApiUrl } from "@/lib/mcp-core";
import { sites } from "@/lib/sites";
import { oauth } from "@/lib/oauth";
import { ConnectGuide, CreateTokenForm, RevokeButton } from "./token-forms";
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

  return (
    <>
      <AppHeader email={user.email}>
        <WorkspaceTile name={workspace.name} id={workspace.id} size={22} />
        <span className="truncate text-sm font-medium">{workspace.name}</span>
      </AppHeader>
      <PageContainer>
        <SettingsTabs />

        {!canManage ? (
          <>
            <section className="card p-5">
              <SectionTitle icon={<SparkleIcon />} tone="purple">AI access</SectionTitle>
              <p className="mt-1 text-sm text-muted">Ask an owner or admin of {workspace.name} for an access token, or connect Claude below by signing in.</p>
            </section>
            <div className="mt-5">{apps}</div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 lg:grid-cols-4">
              <Kpi label="Active tokens" icon={<KeyIcon />} value={active.length} change={null} hint="Not revoked or expired" />
              <Kpi label="Can add things" icon={<NoteIcon />} value={active.filter((t) => canAdd(t.scopes)).length} change={null} hint="Read and add, or notes only" />
              <Kpi label="Used this week" icon={<PulseIcon />} value={active.filter((t) => t.lastUsedAt && now.getTime() - t.lastUsedAt.getTime() < 7 * DAY).length} change={null} hint="Active tokens used in the last 7 days" />
              <Kpi
                label="Expire within 30 days"
                icon={<ClockIcon />}
                value={active.filter((t) => t.expiresAt && t.expiresAt.getTime() - now.getTime() < 30 * DAY).length}
                change={null}
                hint="Make a new one before they stop working"
              />
            </div>
            <p className="mb-5 mt-2 text-xs text-muted">Ask Claude, Cursor or Codex about your traffic, or add chart notes from your deploys. Nothing a token does can delete data.</p>

            <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-5 [&>*]:min-w-0">
                {apps}
                <section className="card p-5" aria-labelledby="tokens-title">
                  <SectionTitle id="tokens-title" icon={<KeyIcon />} tone="purple">
                    Tokens
                  </SectionTitle>
                  <p className="mt-1 text-xs leading-relaxed text-muted">Newest first. Revoking is immediate: the next request with the token fails.</p>
                  {tokens.length === 0 ? (
                    <EmptyState icon={<KeyIcon />} title="No tokens yet">
                      Create one, then paste it into your AI assistant or deploy pipeline.
                    </EmptyState>
                  ) : (
                    <div className="tray mt-4 overflow-x-auto">
                      <table className="dtable">
                        <thead>
                          <tr>
                            <th className="text-left">Token</th>
                            <th className="hidden text-left sm:table-cell">Can</th>
                            <th className="hidden whitespace-nowrap text-left sm:table-cell">Last used</th>
                            <th className="w-24 text-right">
                              <span className="sr-only">Actions</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {tokens.map((t) => {
                            const live = isActive(t, now);
                            const level = accessLevelOf(t.scopes);
                            return (
                              <tr key={t.id} className={live ? undefined : "opacity-60"}>
                                <td>
                                  <span className="flex min-w-0 items-center gap-2.5">
                                    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ${live ? "bg-accent/10 text-accent ring-accent/20" : "bg-surface-2 text-muted ring-line"}`}>
                                      <KeyIcon width={15} height={15} />
                                    </span>
                                    <span className="min-w-0 max-w-[10.5rem] sm:max-w-[22rem]">
                                      <span className="block truncate font-medium">{t.name}</span>
                                      <span className="block truncate text-xs text-muted">
                                        <code>{t.displayPrefix}…</code> · {t.siteIds.map((id) => siteName.get(id) ?? "Deleted website").join(", ")}
                                      </span>
                                      <span className="mt-1 block sm:hidden">
                                        <AccessChip label={accessLabel(t.scopes)} adds={level !== null && level !== "read"} />
                                      </span>
                                    </span>
                                  </span>
                                </td>
                                <td className="hidden sm:table-cell">
                                  <AccessChip label={accessLabel(t.scopes)} adds={level !== null && level !== "read"} />
                                </td>
                                <td className="hidden whitespace-nowrap sm:table-cell">
                                  <span className="block">{lastUsed(t.lastUsedAt, now)}</span>
                                  <span className="block text-xs text-muted">{t.expiresAt ? `Expires ${date.format(t.expiresAt)}` : "Never expires"}</span>
                                </td>
                                <td className="text-right">
                                  {live ? <RevokeButton tokenId={t.id} name={t.name} /> : <span className="chip">{t.revokedAt ? "Revoked" : "Expired"}</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="card p-5" aria-label="How to connect">
                  <ConnectGuide {...endpoints} />
                </section>
              </div>

              <div className="space-y-5 [&>*]:min-w-0">
                <section className="card p-5" aria-labelledby="new-title">
                  <SectionTitle id="new-title" icon={<PlusIcon />}>
                    New token
                  </SectionTitle>
                  {allSites.length === 0 ? (
                    <div className="mt-4">
                      <Notice title="No websites yet">
                        Add a website first.{" "}
                        <Link href="/sites/new" className="font-medium text-accent hover:underline">
                          Add a website
                        </Link>
                      </Notice>
                    </div>
                  ) : (
                    <CreateTokenForm sites={allSites.map(({ id, name, domain }) => ({ id, name, domain }))} expiryChoices={EXPIRY_CHOICES} accessChoices={ACCESS_CHOICES} {...endpoints} />
                  )}
                </section>

                <section className="card p-5" aria-labelledby="rules-title">
                  <SectionTitle id="rules-title" icon={<HelpIcon />}>
                    Good to know
                  </SectionTitle>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
                    {RULES.map((r) => (
                      <li key={r} className="flex gap-2">
                        <span className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                        {r}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </>
        )}
      </PageContainer>
    </>
  );
}

function AccessChip({ label, adds }: { label: string; adds: boolean }) {
  return <span className={`chip whitespace-nowrap ${adds ? "!border-accent/30 !bg-accent/10 !text-accent" : ""}`}>{label}</span>;
}
