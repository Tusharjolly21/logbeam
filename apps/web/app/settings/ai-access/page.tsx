import { isActive } from "@logbeam/access-tokens";
import Link from "next/link";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { EXPIRY_CHOICES, mcpUrl } from "@/lib/mcp-core";
import { sites } from "@/lib/sites";
import { CreateTokenForm, RevokeButton } from "./token-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI access · LogBeam" };

const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function AiAccessPage() {
  await requireUser();
  const workspace = await getCurrentWorkspace();
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [allSites, tokens] = await Promise.all([sites().list(workspace.id), canManage ? accessTokens().list(workspace.id) : Promise.resolve([])]);
  const siteName = new Map(allSites.map((s) => [s.id, s.domain]));
  const now = new Date();

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <span className="text-lg font-semibold tracking-tight">LogBeam</span>
        <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
          Back to dashboard
        </Link>
      </div>

      <h1 className="text-lg font-semibold">AI access</h1>
      <p className="mt-1 text-sm text-muted">
        Ask Claude, Cursor or Codex about your traffic. Each token gives read-only access to the sites you pick, and nothing can be changed through it.
      </p>

      {!canManage ? (
        <p className="mt-6 rounded-xl border border-line bg-surface-1 p-5 text-sm">Ask an owner or admin of {workspace.name} to create an access token.</p>
      ) : (
        <>
          <section className="mt-6 rounded-xl border border-line bg-surface-1 p-5">
            <h2 className="text-sm font-semibold">New token</h2>
            {allSites.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                Add a site first. <Link href="/sites/new" className="text-accent hover:underline">Add a site</Link>
              </p>
            ) : (
              <CreateTokenForm sites={allSites.map(({ id, name, domain }) => ({ id, name, domain }))} expiryChoices={EXPIRY_CHOICES} endpoint={mcpUrl()} />
            )}
          </section>

          <section className="mt-4 rounded-xl border border-line bg-surface-1 p-5">
            <h2 className="text-sm font-semibold">Tokens</h2>
            {tokens.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No tokens yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {tokens.map((t) => {
                  const active = isActive(t, now);
                  return (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-medium">{t.name}</span>
                          <code className="text-xs text-muted">{t.displayPrefix}…</code>
                          {!active && <span className="rounded bg-surface-0 px-1.5 py-0.5 text-xs text-muted">{t.revokedAt ? "Revoked" : "Expired"}</span>}
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {t.siteIds.map((id) => siteName.get(id) ?? "deleted site").join(", ")} · created {day(t.createdAt)}
                          {t.expiresAt ? ` · expires ${day(t.expiresAt)}` : " · no expiry"}
                          {t.lastUsedAt ? ` · last used ${day(t.lastUsedAt)}` : " · never used"}
                        </p>
                      </div>
                      {active && <RevokeButton tokenId={t.id} name={t.name} />}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
