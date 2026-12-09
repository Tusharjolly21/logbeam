import { getCurrentWorkspace } from "@/lib/auth";
import { getSiteForPage } from "@/lib/sites";
import { installSnippet } from "@logbeam/sites";
import { SettingsIcon, TrashIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { DeleteSiteForm, SiteSettingsForm } from "./settings-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site settings · LogBeam" };

/** General settings: the site's name, tracking mode, allowed origins and time zone, and deleting it. */
export default async function SiteSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const section = "card p-5 sm:p-6";
  return (
    <>
      <section className={section}>
        <SectionTitle icon={<SettingsIcon />}>General</SectionTitle>
        {canEdit ? (
          <SiteSettingsForm
            site={{ id: site.id, name: site.name, mode: site.mode, allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone }}
            productTag={installSnippet({ publicKey: site.publicKey, mode: "product" })}
          />
        ) : (
          <p className="mt-2 text-sm text-muted">Viewers cannot change settings.</p>
        )}
      </section>

      {(workspace.role === "owner" || workspace.role === "admin") && (
        <section className="card border-critical/30 p-5 sm:p-6">
          <SectionTitle icon={<TrashIcon />}>Delete site</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Removes {site.domain} from this workspace, stops accepting its events and permanently deletes the events already collected. This cannot be undone.
          </p>
          <DeleteSiteForm siteId={site.id} domain={site.domain} />
        </section>
      )}
    </>
  );
}
