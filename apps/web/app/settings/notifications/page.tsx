import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/app-header";
import { Notice } from "@/components/card";
import { dimensionMark } from "@/components/dimension-mark";
import { Drawer } from "@/components/drawer";
import { Segmented } from "@/components/segmented";
import { PageHeader } from "@/components/shell/page-header";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { emailBaseUrl } from "@/lib/auth-emails";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { isReportFrequency, nextSendTime, previewReport, REPORT_FREQUENCIES, reportStore, type ReportFrequency } from "@/lib/reports";
import { siteStore } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { EmailFrame } from "./email-frame";
import { ReportSample } from "./report-sample";
import { ReportSwitch } from "./report-switch";
import { CalendarIcon, FileIcon, GlobeIcon, MailIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill } from "@/components/settings/settings-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications · LogBeam" };

const BASE = "/settings/notifications";
const LABEL: Record<ReportFrequency, string> = { weekly: "Weekly", monthly: "Monthly" };
const dayFmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

const INSIDE = [
  "Visitors, pageviews, bounce rate and visit duration, with the change against the period before",
  "Your top five pages and top five sources",
  "Revenue and revenue per visitor, when the website has sales",
  "A link to the full period on the dashboard",
];

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await currentSession();
  if (!session) redirect("/login");
  confirmEmailFirst(session.user);
  const { user, workspace } = session;
  const query = firstValues(await searchParams);
  const [sites, subs] = await Promise.all([siteStore().listForWorkspace(workspace.id), reportStore().listForUser(user.id)]);
  const on = new Set(subs.map((s) => `${s.siteId}|${s.frequency}`));
  const siteIds = new Set(sites.map((s) => s.id));
  const active = subs.filter((s) => siteIds.has(s.siteId));
  const now = new Date();
  const remote = remoteIconsEnabled();
  // The next send in UTC days; each site's email arrives at 8 AM in its own time zone on that day or the next.
  const next = (f: ReportFrequency) => dayFmt.format(nextSendTime(f, "UTC", now));

  const previewSite = query.preview ? sites.find((s) => s.id === query.preview) : undefined;
  const previewKind: ReportFrequency = isReportFrequency(query.kind) ? query.kind : "weekly";
  let preview: { subject: string; html: string } | null = null;
  let previewError = false;
  if (previewSite) {
    try {
      preview = await previewReport(getStatsSource(), previewSite, previewKind, emailBaseUrl(process.env), now);
    } catch (err) {
      console.error("[email-reports] preview failed", err);
      previewError = true;
    }
  }

  return (
    <>
      <WorkspaceShell email={user.email}>
        <PageHeader title="Notifications" />

        <div className="grid items-start gap-7 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-7 pb-4">
            <SettingsIntro icon={<MailIcon width={18} height={18} />} title="Email reports" aside={<StatusPill tone={active.length > 0 ? "good" : "off"}>{active.length > 0 ? `${active.length} on` : "None on"}</StatusPill>}>
              A short summary of each website in your inbox. Everyone in {workspace.name} picks their own, and nobody else sees your choices.
            </SettingsIntro>

            <SettingsGroup
              title="Websites"
              hint="Weekly on Mondays, monthly on the 1st, at 8 AM in each site's time zone"
              footer={
                <>
                  Reports go to <span className="font-medium text-ink">{user.email}</span>.
                </>
              }
            >
              {sites.length === 0 ? (
                <SettingsRow
                  icon={<RowTile><GlobeIcon width={16} height={16} /></RowTile>}
                  title="No websites yet"
                  hint="Add a website first, then come back to turn on its reports."
                  control={
                    <Link href="/sites/new" className="btn btn-sm">
                      Add a website
                    </Link>
                  }
                />
              ) : (
                sites.map((s) => (
                  <SettingsRow
                    key={s.id}
                    icon={<RowTile>{dimensionMark("source", s.domain, { remote })}</RowTile>}
                    title={<span className="block truncate">{s.name}</span>}
                    hint={
                      <>
                        {s.name !== s.domain && <span className="block truncate">{s.domain}</span>}
                        <Link href={hrefWith(BASE, {}, { preview: s.id, kind: previewKind })} scroll={false} className="font-medium text-accent hover:underline sm:hidden">
                          Preview email
                        </Link>
                      </>
                    }
                    control={
                      <>
                        {REPORT_FREQUENCIES.map((f) => (
                          <span key={f} className="flex items-center gap-2 pr-1.5 text-xs text-muted">
                            {LABEL[f]}
                            <ReportSwitch siteId={s.id} siteName={s.name} frequency={f} initial={on.has(`${s.id}|${f}`)} />
                          </span>
                        ))}
                        <Link href={hrefWith(BASE, {}, { preview: s.id, kind: previewKind })} scroll={false} className="btn btn-sm max-sm:hidden">
                          Preview
                        </Link>
                      </>
                    }
                  />
                ))
              )}
            </SettingsGroup>

            <SettingsGroup title="Coming up" hint="For the week or month before">
              {REPORT_FREQUENCIES.map((f) => (
                <SettingsRow
                  key={f}
                  compact
                  icon={<RowTile><CalendarIcon width={16} height={16} /></RowTile>}
                  title={`Next ${LABEL[f].toLowerCase()} report`}
                  hint={f === "weekly" ? "Every Monday morning" : "On the 1st of each month"}
                  control={<span className="text-sm tabular-nums text-muted">{next(f)}</span>}
                />
              ))}
            </SettingsGroup>
          </div>

          <section className="tray p-1.5 lg:sticky lg:top-6" aria-labelledby="inside-title">
            <div className="tray-body space-y-4 p-4">
              <div>
                <h3 id="inside-title" className="flex items-center gap-2 text-sm font-medium">
                  <FileIcon width={15} height={15} className="text-muted" aria-hidden />
                  What is in a report
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">Days follow each site&apos;s time zone, like the dashboard, so the numbers match it.</p>
              </div>
              <ReportSample />
              <ul className="space-y-2 text-xs leading-relaxed text-muted">
                {INSIDE.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="mt-[0.45rem] size-1 shrink-0 rounded-full bg-[var(--text-secondary,currentColor)]" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </WorkspaceShell>

      {previewSite && (
        <Drawer
          label="Email preview"
          closeHref={BASE}
          header={
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted">{LABEL[previewKind]} report preview</div>
              <div className="truncate font-display text-base font-semibold tracking-tight">{preview?.subject ?? previewSite.name}</div>
            </div>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label="Report"
              value={previewKind}
              items={REPORT_FREQUENCIES.map((f) => ({ key: f, label: LABEL[f], href: hrefWith(BASE, {}, { preview: previewSite.id, kind: f }) }))}
            />
            <span className="text-xs text-muted">To {user.email}</span>
          </div>
          {previewError || !preview ? (
            <Notice tone="warning" title="The preview could not load">
              The numbers for {previewSite.name} could not be read just now. Try again in a moment.
            </Notice>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-muted">
                The real {previewKind === "weekly" ? "report for last week" : "report for last month"}, as it would arrive now. Sent reports also carry a link to unsubscribe.
              </p>
              <EmailFrame html={preview.html} title={`${LABEL[previewKind]} report for ${previewSite.name}`} />
            </>
          )}
        </Drawer>
      )}
    </>
  );
}
