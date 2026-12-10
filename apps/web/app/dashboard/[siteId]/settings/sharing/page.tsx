import { SHARE_CARDS } from "@logbeam/sites";
import Link from "next/link";
import { ArrowRightIcon, AssistantIcon, LinkIcon, ShareIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { shareLinks } from "@/lib/share-links";
import { getSiteForPage } from "@/lib/sites";
import { ShareLinkRow } from "../share-form";
import { ShareOptionsForm } from "../share-options-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Public link · LogBeam" };

/** The public share page of a site: the link, what it shows, who can open it, and a pointer to AI access tokens. */
export default async function SharingSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const share = await shareLinks().status(workspace.id, site.id);
  const shareLink = share.ok ? share.value : null;
  const shareToken = shareLink?.token ?? null;

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro
        icon={<ShareIcon width={18} height={18} />}
        title="Public link"
        aside={shareLink ? <StatusPill tone="good">Live</StatusPill> : <StatusPill tone="off">Off</StatusPill>}
      >
        A page with {site.domain}&apos;s numbers for your team, investors or an open startup page. Nobody can change anything there.
      </SettingsIntro>

      <SettingsGroup title="Link" footer="It never shows individual visitors, goals, funnels or settings. Replacing or turning off the link stops the old one at once.">
        {canEdit ? (
          <ShareLinkRow siteId={site.id} token={shareToken} />
        ) : (
          <SettingsRow icon={<RowTile><LinkIcon width={16} height={16} /></RowTile>} title={shareLink ? "This site has a public link" : "No public link"} hint="Owners and admins manage the public link." />
        )}
      </SettingsGroup>

      {canEdit && shareLink && (
        <ShareOptionsForm siteId={site.id} view={{ token: shareLink.token, all: SHARE_CARDS, cards: shareLink.cards, hasPassword: shareLink.passwordHash !== null, embed: shareLink.embed }} />
      )}

      <SettingsGroup title="AI access">
        <SettingsRow
          icon={<RowTile><AssistantIcon width={16} height={16} /></RowTile>}
          title="Ask AI about this site"
          hint="Claude, Cursor or Codex can read its traffic with a read-only token."
          control={
            <Link href="/settings/ai-access" className="btn btn-sm gap-1">
              Manage <ArrowRightIcon width={14} height={14} />
            </Link>
          }
        />
      </SettingsGroup>
    </div>
  );
}
