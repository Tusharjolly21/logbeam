import { parseExclusion, ruleCoversIp } from "@logbeam/sites";
import { headers } from "next/headers";
import { CodeIcon, ShieldIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { clientIp } from "@/lib/auth-core";
import { getExclusionStore } from "@/lib/exclusions";
import { ownVisits } from "@/lib/exclusions-view";
import { getSiteForPage } from "@/lib/sites";
import { ExclusionRules, type ExclusionRow } from "./exclusions-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Excluded traffic · LogBeam" };

/** Excluded traffic: your team's own visits left out automatically, the rules, a row to add one, and the API for scripts. */
export default async function ExclusionsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const store = getExclusionStore();
  const [stored, autoSites] = await Promise.all([store.list(site.id), store.autoSites([site.id])]);
  const yourIp = viewerIp(await headers());
  const rules: ExclusionRow[] = stored.map(({ id, kind, value, auto }) => ({ id, kind, value, auto, coversYou: !!yourIp && ruleCoversIp({ kind, value }, yourIp) }));
  const own = yourIp ? ownVisits(stored, yourIp) : null;

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<ShieldIcon width={18} height={18} />} title="Excluded traffic">
        Keep your own visits, your office, a staging host or private pages out of {site.domain}&apos;s reports.
      </SettingsIntro>

      <SettingsGroup
        title="Rules"
        hint="Matching visits are never stored. A new rule applies within two minutes."
        footer={canEdit ? "Rules don't change visits already counted." : "Viewers can see the rules but cannot change them."}
      >
        <ExclusionRules siteId={site.id} domain={site.domain} rules={rules} own={own} auto={autoSites.has(site.id)} canEdit={canEdit} />
      </SettingsGroup>

      <SettingsGroup title="For developers">
        <SettingsRow
          icon={<RowTile><CodeIcon width={16} height={16} /></RowTile>}
          title="Manage rules from a script"
          hint={
            <>
              <code className="font-mono text-ink">GET</code> and <code className="font-mono text-ink">POST /api/v1/exclusions</code> with an access token that can change the site. Tokens add rules but never remove them.
            </>
          }
        />
      </SettingsGroup>
    </div>
  );
}

/** The viewer's own address, offered as a one-click rule. Only a real IP (not "unknown") is offered. */
function viewerIp(h: Headers): string | null {
  const ip = clientIp(h);
  return parseExclusion("ip", ip).ok ? ip : null;
}
