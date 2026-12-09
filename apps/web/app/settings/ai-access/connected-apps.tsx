import { ConfirmDelete } from "@/components/confirm-dialog";
import type { Connection } from "@logbeam/oauth";
import { EmptyState } from "@/components/card";
import { AppMark } from "@/components/app-mark";
import { BrandChip } from "@/components/brand-chip";
import { CopyButton } from "@/components/copy-button";
import { LinkIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { disconnectApp } from "./actions";

const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

interface Props {
  connections: Connection[];
  mcpUrl: string;
  userId: string;
  siteName: Map<string, string>;
  lastUsed: (at: Date | null) => string;
}

/** Apps connected with "Sign in" (OAuth): Claude.ai, Claude Desktop and other MCP clients. No token to paste. */
export function ConnectedApps({ connections, mcpUrl, userId, siteName, lastUsed }: Props) {
  return (
    <section className="card p-5" aria-labelledby="apps-title">
      <SectionTitle id="apps-title" icon={<LinkIcon />} tone="purple">
        Connected apps
      </SectionTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        In Claude.ai or Claude Desktop, open Settings, Connectors, Add custom connector, and paste this address. Claude asks you to sign in to LogBeam and pick the websites; no token needed.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <BrandChip id="claude" label="Claude.ai" />
        <BrandChip id="claude" label="Claude Desktop" />
        <BrandChip id="claude" label="Claude Code" />
        <BrandChip id="cursor" label="Cursor" />
        <BrandChip id="mcp" label="Any MCP client" />
      </div>
      <div className="inset mt-3 flex items-center gap-2 px-3 py-2">
        <code className="min-w-0 flex-1 truncate text-xs">{mcpUrl}</code>
        <CopyButton text={mcpUrl} />
      </div>
      {connections.length === 0 ? (
        <EmptyState icon={<LinkIcon />} title="No apps connected yet">
          Apps you connect by signing in show up here, and you can disconnect them any time.
        </EmptyState>
      ) : (
        <div className="tray mt-4 overflow-x-auto">
          <table className="dtable">
            <thead>
              <tr>
                <th className="text-left">App</th>
                <th className="hidden whitespace-nowrap text-left sm:table-cell">Last used</th>
                <th className="w-28 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {connections.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="flex min-w-0 items-center gap-3">
                      <AppMark name={c.clientName} />
                      <div className="min-w-0">
                        <span className="block truncate font-medium">{c.clientName}</span>
                        <span className="block truncate text-xs text-muted">
                          {c.scopes.includes("analytics:write") ? "Read and add" : "Read only"} · {c.siteIds.map((id) => siteName.get(id) ?? "Deleted website").join(", ")}
                        </span>
                        <span className="block text-xs text-muted">
                          Connected {date.format(c.createdAt)}
                          {c.userId === userId ? " by you" : ""}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="hidden whitespace-nowrap sm:table-cell">{lastUsed(c.lastUsedAt)}</td>
                  <td className="text-right">
                    <ConfirmDelete
                      action={disconnectApp}
                      title="Disconnect this app?"
                      subject={c.clientName}
                      description="It can no longer read your analytics or add notes. You can connect it again by signing in from the app."
                      confirmLabel="Disconnect"
                      pendingLabel="Disconnecting…"
                      icon={<LinkIcon />}
                      trigger={
                        <button aria-label={`Disconnect ${c.clientName}`} className="btn btn-danger btn-sm">
                          Disconnect
                        </button>
                      }
                    >
                      <input type="hidden" name="grantId" value={c.id} />
                    </ConfirmDelete>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
