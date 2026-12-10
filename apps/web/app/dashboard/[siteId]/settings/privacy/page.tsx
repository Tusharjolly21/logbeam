import { LockIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { parseSubject } from "@/lib/privacy";
import { getSiteForPage } from "@/lib/sites";
import { PrivacyRequestForm } from "./privacy-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy requests · LogBeam" };

/** ?kind=visitor&id=… prefills the form, so other pages (a visitor's profile) can link straight here. */
export default async function PrivacyPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ kind?: string; id?: string }> }) {
  const { siteId } = await params;
  const query = await searchParams;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canHandle = workspace.role === "owner" || workspace.role === "admin";
  const prefill = parseSubject(query.kind, query.id);

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<LockIcon width={18} height={18} />} title="Privacy requests">
        When someone asks what {site.domain} keeps about them, or asks you to erase it (GDPR, CCPA), hand them a copy or delete it here.
      </SettingsIntro>
      {canHandle ? (
        <PrivacyRequestForm siteId={site.id} initialKind={prefill?.kind ?? "user"} initialId={prefill?.id ?? ""} />
      ) : (
        <SettingsGroup title="Requests">
          <SettingsRow icon={<RowTile><LockIcon width={16} height={16} /></RowTile>} title="Owners and admins only" hint="Ask one of them to download or erase someone's data." />
        </SettingsGroup>
      )}
    </div>
  );
}
