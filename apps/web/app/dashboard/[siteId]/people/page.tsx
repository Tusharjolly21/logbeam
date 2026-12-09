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

export const dynamic = "force-dynamic";
export const metadata = { title: "People · LogBeam" };

const PAGE = 50;

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function PeoplePage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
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

  return (
    <>
      <PageHeader title="People" />
      {error || !rows ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <Card
          title="People"
          icon={<PersonIcon />}
          tone="teal"
          hint={`Signed-in users of ${site.domain}, most recently active first, times in ${site.timezone}. Each person joins every device they signed in on, so visits before sign-in and on other devices count as theirs.`}
        >
          <form action={basePath} className="mt-3 flex max-w-md items-center gap-2" role="search">
            <label className="relative min-w-0 flex-1">
              <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input name="q" defaultValue={search} placeholder="Search by user id, name, email or any trait" maxLength={MAX_SEARCH_LENGTH} aria-label="Search people" className="field w-full pl-8 text-sm" />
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

          {rows.length === 0 ? (
            search ? (
              <EmptyState icon={<SearchIcon />} title={`No one matches “${search}”`}>
                Search looks in user ids and in the current value of every trait.
              </EmptyState>
            ) : (
              <EmptyState
                icon={<PersonIcon />}
                title="No signed-in people yet"
                action={
                  <div className="w-[min(32rem,80vw)] text-left">
                    <CodeBlock label="After sign-in" text={'logbeam("identify", user.id, { name: user.name, plan: user.plan });'} />
                  </div>
                }
              >
                Set the site to Product mode in Site settings, then tell LogBeam who signed in. Their earlier anonymous visits join them automatically.
              </EmptyState>
            )
          ) : (
            <div className="tray mt-4 overflow-x-auto">
              <table className="dtable min-w-[560px]">
                <thead>
                  <tr>
                    <th className="text-left">Person</th>
                    <th className="w-24 text-right">Devices</th>
                    <th className="text-right">First seen</th>
                    <th className="text-right">Last seen</th>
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
                        <td className="whitespace-nowrap text-right text-muted">{formatDateTime(p.firstSeen, site.timezone)}</td>
                        <td className="whitespace-nowrap text-right">{formatDateTime(p.lastSeen, site.timezone)}</td>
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
