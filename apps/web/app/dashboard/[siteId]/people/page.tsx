import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { PersonIcon, SearchIcon } from "@/components/icons";
import { VisitorAvatar } from "@/components/visitor-avatar";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount, formatDateTime } from "@/lib/format";
import { personStore, type PersonSummary } from "@/lib/persons";
import { LABEL_TRAITS, MAX_SEARCH_LENGTH } from "@/lib/persons/types";
import { personTitle } from "@/lib/persons/view";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { ZoneTag } from "@/components/viewer-clock";
import { SetupSteps } from "@/components/install/setup-steps";
import { IDENTIFY_CALL, RESET_CALL } from "@/lib/install/feature-prompts";
import { identifySetup } from "@/lib/install/setup-props";

export const dynamic = "force-dynamic";
export const metadata = { title: "People · LogBeam" };

const PAGE = 50;

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function PeoplePage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const query = firstValues(await searchParams);
  const search = (query.q ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  const shown = Math.min(Math.max(Number.parseInt(query.limit ?? "", 10) || PAGE, PAGE), 500);
  const basePath = `/dashboard/${site.id}/people`;

  let rows: PersonSummary[] | null = null;
  let names: Record<string, Record<string, unknown>> = {};
  let error: string | null = null;
  try {
    const store = personStore();
    // One extra row tells us whether there is more to load.
    rows = await store.list(site.id, { search: search || undefined, limit: shown + 1, offset: 0 });
    names = await store.traitsOf(site.id, rows.slice(0, shown).map((r) => r.personId), LABEL_TRAITS);
  } catch (e) {
    console.error("people query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load people. Check the server logs.";
  }
  const more = rows !== null && rows.length > shown;
  // Nobody signed in yet: only the setup steps, without a search box or a hint that explains an empty list.
  const nobodyYet = rows !== null && rows.length === 0 && !search;

  return (
    <>
      <PageHeader title="People">
        Signed-in users your site tells LogBeam about, with everything each one did.
      </PageHeader>
      {error || !rows ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <Card
          title="People"
          icon={<PersonIcon />}
          tone="teal"
          hint={nobodyYet ? undefined : `Most recently active first. Once someone signs in on a phone or laptop, their visits on it count as theirs, including the ones before they signed in.`}
        >
          {!nobodyYet && (
            <form action={basePath} className="mt-3 flex max-w-md items-center gap-2" role="search">
              <label className="relative min-w-0 flex-1">
                <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                <input name="q" defaultValue={search} placeholder="Search by user id, name, email or any detail" maxLength={MAX_SEARCH_LENGTH} aria-label="Search people" className="field w-full pl-8 text-sm" />
              </label>
              <button type="submit" className="btn btn-sm">
                Search
              </button>
              {search && (
                <Link href={basePath} className="btn btn-sm">
                  Clear
                </Link>
              )}
            </form>
          )}

          {rows.length === 0 ? (
            search ? (
              <EmptyState icon={<SearchIcon />} title={`No one matches “${search}”`}>
                Search looks in user ids and in every detail your app sends about a person.
              </EmptyState>
            ) : (
              <SetupSteps
                icon={<PersonIcon />}
                title="No signed-in people yet"
                prompt={identifySetup(site).prompt}
                moreHref={identifySetup(site).everythingHref}
                promptHint="It adds two small calls: one when someone signs in, one when they sign out."
                turnOn={site.mode === "product" ? null : { siteId: site.id, canEdit: role !== "viewer" }}
                byHand={
                  <>
                    <CodeBlock label="After sign-in, and on load when already signed in" text={IDENTIFY_CALL} />
                    <CodeBlock label="On sign-out" text={RESET_CALL} />
                    <p className="text-xs leading-relaxed text-muted">
                      Your LogBeam script tag needs <code className="font-mono text-ink">data-mode=&quot;product&quot;</code>. The first argument is your own user id; the rest is shown on each person and can be searched.
                    </p>
                  </>
                }
              >
                See each of your users by name, with every visit they made before and after signing in.
              </SetupSteps>
            )
          ) : (
            <div className="tray mt-4 overflow-x-auto">
              <table className="dtable min-w-[560px]">
                <thead>
                  <tr>
                    <th className="text-left">Person</th>
                    <th className="w-24 text-right">Devices</th>
                    <th className="text-right">
                      First seen
                      <ZoneTag />
                    </th>
                    <th className="text-right">
                      Last seen
                      <ZoneTag />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map((p) => {
                    const { title, subtitle } = personTitle(p.personId, names[p.personId] ?? {});
                    return (
                      <tr key={p.personId}>
                        <td>
                          <Link href={`${basePath}/${encodeURIComponent(p.personId)}`} className="group flex items-center gap-3 rounded-lg">
                            <VisitorAvatar label={p.personId} size={32} />
                            <span className="min-w-0">
                              <span className={`block truncate font-medium group-hover:underline ${subtitle ? "" : "font-mono text-[0.82rem]"}`}>{title}</span>
                              {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
                            </span>
                          </Link>
                        </td>
                        <td className="tabular text-right">{formatCount(p.deviceCount)}</td>
                        <td className="whitespace-nowrap text-right text-muted">{formatDateTime(p.firstSeen, clock.zone)}</td>
                        <td className="whitespace-nowrap text-right">{formatDateTime(p.lastSeen, clock.zone)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {more && (
            <div className="mt-4 text-center">
              <Link href={hrefWith(basePath, query, { limit: String(shown + PAGE) })} scroll={false} className="btn btn-sm">
                Load more people
              </Link>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
