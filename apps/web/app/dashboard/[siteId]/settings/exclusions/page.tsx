import { parseExclusion } from "@logbeam/sites";
import { headers } from "next/headers";
import Link from "next/link";
import { ShieldIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { clientIp } from "@/lib/auth-core";
import { getExclusionStore } from "@/lib/exclusions";
import { getSiteForPage } from "@/lib/sites";
import { ExclusionsForm, type ExclusionRow } from "./exclusions-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Excluded traffic · LogBeam" };

export default async function ExclusionsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const rules: ExclusionRow[] = (await getExclusionStore().list(site.id)).map(({ id, kind, value }) => ({ id, kind, value }));
  const yourIp = viewerIp(await headers());

  return (
    <div className="max-w-3xl space-y-5">
      <Link href={`/dashboard/${site.id}/settings`} className="text-sm text-muted hover:text-ink">
        ← Site settings
      </Link>

      <section className="card p-5 sm:p-6">
        <SectionTitle icon={<ShieldIcon />} tone="green">Excluded traffic</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Keep your own visits, your office, a staging host or private pages out of {site.domain}&apos;s reports. Visits that match a rule are dropped before they are stored, so they never count. A new rule applies within a minute and does not change visits already counted.
        </p>
        <ExclusionsForm siteId={site.id} rules={rules} yourIp={yourIp} canEdit={canEdit} />
        {!canEdit && <p className="mt-3 text-sm text-muted">Viewers can see the rules but cannot change them.</p>}
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Scripts can manage these rules too, with an access token that can change the site: <code className="text-ink">GET</code> and <code className="text-ink">POST /api/v1/exclusions</code>. Tokens can add rules but never remove them.
      </p>
    </div>
  );
}

/** The viewer's own address, offered as a one-click rule. Only a real IP (not "unknown") is offered. */
function viewerIp(h: Headers): string | null {
  const ip = clientIp(h);
  return parseExclusion("ip", ip).ok ? ip : null;
}
