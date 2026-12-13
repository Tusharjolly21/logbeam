import type { Connection } from "@logbeam/oauth";
import { AppMark } from "@/components/app-mark";
import { CopyButton } from "@/components/copy-button";
import { LinkIcon } from "@/components/icons";
import { RemoveMenu } from "@/components/settings/remove-menu";
import { RowTile, SettingsRow } from "@/components/settings/settings-ui";
import { appIdentity } from "@/lib/app-identity";
import { disconnectApp } from "./actions";

const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

interface Props {
  connections: Connection[];
  mcpUrl: string;
  userId: string;
  siteName: Map<string, string>;
  lastUsed: (at: Date | null) => string;
}

/**
 * The rows of the "Connect by signing in" tray: the connector address to paste into Claude or any MCP client, then
 * each app connected with "Sign in" (OAuth), with Disconnect in its "⋯" menu. No token to paste.
 */
export function ConnectedApps({ connections, mcpUrl, userId, siteName, lastUsed }: Props) {
  return (
    <>
      <SettingsRow
        compact
        icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>}
        title="Connector address"
        hint={<span className="block truncate font-mono">{mcpUrl}</span>}
        control={<CopyButton text={mcpUrl} />}
      />
      {connections.length === 0 ? (
        <SettingsRow icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>} title="No apps connected yet" hint="Apps you connect by signing in show up here, and you can disconnect them any time." />
      ) : (
        connections.map((c) => {
          const identity = appIdentity(c.clientName, c.clientRedirectUris);
          return (
            <SettingsRow
              key={c.id}
              compact
              icon={<AppMark brand={identity.kind === "verified" ? identity.brand : null} />}
              title={<span className="block truncate">{c.clientName}</span>}
              hint={
                <span className="block truncate">
                  {identity.kind === "mismatch" ? `Not verified: returns to ${identity.hosts.join(", ") || "an unknown address"} · ` : ""}
                  {c.scopes.includes("analytics:write") ? "Read and add" : "Read only"} · {c.siteIds.map((id) => siteName.get(id) ?? "Deleted website").join(", ")} · Connected {date.format(c.createdAt)}
                  {c.userId === userId ? " by you" : ""} · Last used {lastUsed(c.lastUsedAt).toLowerCase()}
                </span>
              }
              control={
                <RemoveMenu
                  label={`More actions for ${c.clientName}`}
                  itemLabel="Disconnect"
                  action={disconnectApp}
                  title="Disconnect this app?"
                  subject={c.clientName}
                  description="It can no longer read your analytics or add notes. You can connect it again by signing in from the app."
                >
                  <input type="hidden" name="grantId" value={c.id} />
                </RemoveMenu>
              }
            />
          );
        })
      )}
    </>
  );
}
