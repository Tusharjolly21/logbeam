import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { AssistantIcon, EyeIcon, LockIcon, SearchIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { searchConsole } from "@/lib/search-console";
import { shortDate } from "@/lib/settings/revenue-view";
import { CONNECT_NOTES, connectNote, searchConsoleStatus, searchConsoleView } from "@/lib/settings/search-console-view";
import { getSiteForPage } from "@/lib/sites";
import { SearchConsoleRows } from "./search-console-rows";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search Console settings · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** What LogBeam reads once connected, as quiet fact rows. */
const READS = [
  { icon: <SearchIcon width={16} height={16} />, title: "Google searches", hint: "The searches that showed your pages, with clicks, times shown and average position." },
  { icon: <AssistantIcon width={16} height={16} />, title: "AI Overviews and AI Mode", hint: "How often Google's AI answers showed your pages, and how many people clicked through." },
  { icon: <EyeIcon width={16} height={16} />, title: "Read when you look", hint: "LogBeam asks Google when you open a report. Nothing is copied, and Google keeps 16 months." },
] as const;

/**
 * Search Console: connect the site's Google Search Console property (read-only), pick which property it is, or
 * disconnect. The Search report reads Google's numbers through this connection.
 */
export default async function SearchConsoleSettingsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = searchConsole();
  const connection = service.availability === "ready" ? await service.get(site.id) : null;
  // Only ask Google for the property list when someone may pick from it.
  const listed = connection && !connection.brokenAt && canEdit ? await service.properties(site.id) : null;
  const view = searchConsoleView({
    availability: service.availability,
    // properties() may have just marked the connection broken.
    connection: listed && !listed.ok && listed.reason === "broken" ? await service.get(site.id) : connection,
    domain: site.domain,
    properties: listed ? (listed.ok ? listed : { ok: false, error: listed.error }) : null,
  });
  const status = searchConsoleStatus(view);
  const raw = (await searchParams).google;
  const note = connectNote(Array.isArray(raw) ? raw[0] : raw);
  const shownNote = note && !(note === "connected" && view.kind !== "connected") ? CONNECT_NOTES[note] : null;
  const connectHref = `/api/sites/${site.id}/search-console/connect`;
  const connectedLabel = view.kind === "connected" || view.kind === "pick" ? `Connected on ${shortDate(view.connectedAt.toISOString())} · read-only` : null;

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<BrandMark id="google" size={18} />} title="Search Console" aside={<StatusPill tone={status.tone}>{status.label}</StatusPill>}>
        See the Google searches that show {site.domain}, and how often Google&apos;s AI answers show it.
      </SettingsIntro>

      {shownNote && (
        <Notice tone={shownNote.tone} title={shownNote.title} role={shownNote.tone === "critical" ? "alert" : "status"}>
          {shownNote.text}
        </Notice>
      )}

      {view.kind === "unavailable" ? (
        <Notice title="Connecting Google is not switched on for this LogBeam server yet.">
          {view.reason === "no_google_app" ? (
            <>
              It needs a Google sign-in app: set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> on the web app.
            </>
          ) : (
            <>
              Set <code>LOGBEAM_SECRETS_KEY</code> (32 random bytes in base64) on the web app, so the Google token can be stored sealed.
            </>
          )}
        </Notice>
      ) : (
        <SettingsGroup
          title="Google account"
          hint={
            <span className="inline-flex items-center gap-1.5">
              <LockIcon width={12} height={12} /> Read-only: LogBeam never changes anything in Search Console
            </span>
          }
        >
          <SearchConsoleRows siteId={site.id} domain={site.domain} view={view} connectHref={connectHref} canEdit={canEdit} connectedLabel={connectedLabel} />
        </SettingsGroup>
      )}

      <SettingsGroup title="What LogBeam reads">
        {READS.map((r) => (
          <SettingsRow key={r.title} icon={<RowTile>{r.icon}</RowTile>} title={r.title} hint={r.hint} />
        ))}
      </SettingsGroup>
    </div>
  );
}
