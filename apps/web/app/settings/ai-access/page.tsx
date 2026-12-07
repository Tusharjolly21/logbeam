import { isActive } from "@logbeam/access-tokens";
import Link from "next/link";
import { SettingsTabs } from "@/components/settings-tabs";
import { AppHeader, PageContainer, PageTitle } from "@/components/app-header";
import { EmptyState } from "@/components/card";
import { KeyIcon } from "@/components/icons";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { EXPIRY_CHOICES, mcpUrl } from "@/lib/mcp-core";
import { sites } from "@/lib/sites";
import { CreateTokenForm, RevokeButton } from "./token-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI access · LogBeam" };

const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function AiAccessPage() {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [allSites, tokens] = await Promise.all([sites().list(workspace.id), canManage ? accessTokens().list(workspace.id) : Promise.resolve([])]);
  const siteName = new Map(allSites.map((s) => [s.id, s.domain]));
  const now = new Date();

  return (
    <>
      <AppHeader email={user.email}>
        <span className="text-sm font-medium">AI access</span>
      </AppHeader>
      <PageContainer width="max-w-3xl">
        <SettingsTabs />
        <PageTitle title="AI access">
          Ask Claude, Cursor or Codex about your traffic. Each token gives read-only access to the sites you pick, and nothing can be changed through it.
        </PageTitle>

        {!canManage ? (
          <p className="card p-5 text-sm">Ask an owner or admin of {workspace.name} to create an access token.</p>
        ) : (
          <div className="space-y-5">
            <section className="card p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold tracking-tight">New token</h2>
              {allSites.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Add a site first.{" "}
                  <Link href="/sites/new" className="font-medium text-accent hover:underline">
                    Add a site
                  </Link>
                </p>
              ) : (
                <CreateTokenForm sites={allSites.map(({ id, name, domain }) => ({ id, name, domain }))} expiryChoices={EXPIRY_CHOICES} endpoint={mcpUrl()} />
              )}
            </section>

            <section className="card p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold tracking-tight">Tokens</h2>
              {tokens.length === 0 ? (
                <EmptyState icon={<KeyIcon />} title="No tokens yet">
                  Create one above, then paste it into your AI client.
                </EmptyState>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {tokens.map((t) => {
                    const active = isActive(t, now);
                    return (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ${active ? "bg-accent/10 text-accent ring-accent/20" : "bg-surface-0 text-muted ring-line"}`}>
                            <KeyIcon />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-medium">{t.name}</span>
                              <code className="rounded-md bg-surface-0 px-1.5 py-0.5 text-xs text-muted ring-1 ring-line">{t.displayPrefix}…</code>
                              {!active && <span className="chip">{t.revokedAt ? "Revoked" : "Expired"}</span>}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-muted">
                              {t.siteIds.map((id) => siteName.get(id) ?? "deleted site").join(", ")} · created {day(t.createdAt)}
                              {t.expiresAt ? ` · expires ${day(t.expiresAt)}` : " · no expiry"}
                              {t.lastUsedAt ? ` · last used ${day(t.lastUsedAt)}` : " · never used"}
                            </p>
                          </div>
                        </div>
                        {active && <RevokeButton tokenId={t.id} name={t.name} />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </PageContainer>
    </>
  );
}
