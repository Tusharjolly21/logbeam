import { installSnippet } from "@logbeam/sites";
import { SettingsIcon } from "@/components/icons";
import { SettingsGroup, SettingsIntro } from "@/components/settings/settings-ui";
import { SiteIcon } from "@/components/site-icon";
import { getCurrentWorkspace } from "@/lib/auth";
import { getSiteForPage } from "@/lib/sites";
import { DeleteSiteRow, SiteSettingsForm } from "./settings-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site settings · LogBeam" };

/** General settings: the site's name, tracking mode, time zone and allowed websites, and deleting it. */
export default async function SiteSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const canDelete = workspace.role === "owner" || workspace.role === "admin";
  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro
        icon={<SettingsIcon width={18} height={18} />}
        title="General"
        aside={
          <span className="chip">
            <SiteIcon domain={site.domain} size={14} />
            {site.domain}
          </span>
        }
      >
        How {site.name} is named, counted and timed.
      </SettingsIntro>
      {canEdit ? (
        <SiteSettingsForm
          site={{ id: site.id, name: site.name, mode: site.mode, allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone }}
          productTag={installSnippet({ publicKey: site.publicKey, mode: "product" })}
        />
      ) : (
        <p className="text-sm text-muted">Viewers cannot change settings.</p>
      )}
      {canDelete && (
        <SettingsGroup title="Danger zone">
          <DeleteSiteRow siteId={site.id} domain={site.domain} />
        </SettingsGroup>
      )}
    </div>
  );
}
