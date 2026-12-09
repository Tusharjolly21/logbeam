import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader, PageContainer } from "@/components/app-header";
import { Notice } from "@/components/card";
import { dimensionMark } from "@/components/dimension-mark";
import { Drawer } from "@/components/drawer";
import { Kpi } from "@/components/kpi";
import { Segmented } from "@/components/segmented";
import { SettingsTabs } from "@/components/settings-tabs";
import { PersonAvatar } from "@/components/team/avatars";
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
import { BellIcon, CalendarIcon, FileIcon, GlobeIcon, MailIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";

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
  const who = user.name || user.email;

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
      <AppHeader email={user.email}>
        <PersonAvatar label={who} seed={user.id} size={22} />
        <span className="truncate text-sm font-medium">{who}</span>
      </AppHeader>
      <PageContainer>
        <SettingsTabs />

        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 lg:grid-cols-4">
          <Kpi label="Reports on" icon={<BellIcon />} value={active.length} change={null} hint="Weekly and monthly reports you get, across this workspace's websites" />
          <Kpi label="Websites" icon={<GlobeIcon />} value={sites.length} change={null} hint={`Websites in ${workspace.name}`} />
          <Kpi label="Next weekly report" icon={<CalendarIcon />} value={next("weekly")} change={null} hint="Every Monday at 8 AM in each website's time zone, for the week before" />
          <Kpi label="Next monthly report" icon={<CalendarIcon />} value={next("monthly")} change={null} hint="On the 1st at 8 AM in each website's time zone, for the month before" />
        </div>
        <p className="mb-5 mt-2 text-xs text-muted">
          Reports go to <span className="font-medium text-ink">{user.email}</span>. Everyone in {workspace.name} picks their own, and nobody else sees your choices.
        </p>

        <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="card p-5" aria-labelledby="reports-title">
            <SectionTitle id="reports-title" icon={<MailIcon />} tone="blue">
              Email reports
            </SectionTitle>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              A short summary of each website in your inbox. Weekly reports come on Monday morning for the week before, monthly ones on the 1st for the month before.
            </p>
            {sites.length === 0 ? (
              <div className="mt-4">
                <Notice title="No websites yet">
                  Add a website first, then come back to turn on its reports.{" "}
                  <Link href="/sites/new" className="font-medium text-accent hover:underline">
                    Add a website
                  </Link>
                </Notice>
              </div>
            ) : (
              <div className="tray mt-4 overflow-x-auto">
                <table className="dtable">
                  <thead>
                    <tr>
                      <th className="text-left">Website</th>
                      {REPORT_FREQUENCIES.map((f) => (
                        <th key={f} className="w-20 text-center sm:w-24">
                          {LABEL[f]}
                        </th>
                      ))}
                      <th className="hidden w-28 text-right sm:table-cell">
                        <span className="sr-only">Preview</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sites.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <span className="flex min-w-0 items-center gap-2.5">
                            {dimensionMark("source", s.domain, { remote })}
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{s.name}</span>
                              {s.name !== s.domain && <span className="block truncate text-xs text-muted">{s.domain}</span>}
                              <Link href={hrefWith(BASE, {}, { preview: s.id, kind: previewKind })} scroll={false} className="mt-0.5 block text-xs font-medium text-accent sm:hidden">
                                Preview email
                              </Link>
                            </span>
                          </span>
                        </td>
                        {REPORT_FREQUENCIES.map((f) => (
                          <td key={f} className="text-center">
                            <ReportSwitch siteId={s.id} siteName={s.name} frequency={f} initial={on.has(`${s.id}|${f}`)} />
                          </td>
                        ))}
                        <td className="hidden text-right sm:table-cell">
                          <Link href={hrefWith(BASE, {}, { preview: s.id, kind: previewKind })} scroll={false} className="btn btn-sm">
                            Preview
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card p-5" aria-labelledby="inside-title">
            <SectionTitle id="inside-title" icon={<FileIcon />}>
              What is in a report
            </SectionTitle>
            <p className="mt-1 text-xs leading-relaxed text-muted">Days follow each site's time zone, like the dashboard, so the numbers match it.</p>
            <div className="mt-4">
              <ReportSample />
            </div>
            <ul className="mt-4 space-y-2 text-xs leading-relaxed text-muted">
              {INSIDE.map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </PageContainer>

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
