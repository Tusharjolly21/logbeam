import Link from "next/link";
import { Card } from "@/components/card";
import { RangePicker } from "@/components/range-picker";
import { VisitorsTable } from "@/components/visitors-table";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { PAGE_SIZE, parseLimit } from "@/lib/dashboard/limit";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import type { VisitorRow } from "@/lib/journeys/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitors · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function VisitorsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query);
  const limit = parseLimit(query.limit);
  const basePath = `/dashboard/${site.id}/visitors`;
  const keep = hrefWith("", { range: query.range, from: query.from, to: query.to }, {});

  let rows: VisitorRow[] | null = null;
  let error: string | null = null;
  try {
    // One extra row tells us whether there is more to load.
    rows = await getStatsSource().visitors(site.id, range, limit + 1, 0);
  } catch (e) {
    console.error("visitors query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load visitors. Check the server logs.";
  }
  const more = rows !== null && rows.length > limit;

  return (
    <>
      <div className="mb-4">
        <RangePicker range={range} basePath={basePath} params={{ ...query, limit: undefined }} />
      </div>
      {error || !rows ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          {error}
        </div>
      ) : (
        <Card title="Visitors">
          <p className="mt-1 text-xs text-muted">
            Most recently active first, times in {site.timezone}. In Private mode a visitor is one person on one day, because ids rotate at midnight UTC; in Product mode a visitor keeps their id across days.
          </p>
          <VisitorsTable rows={rows.slice(0, limit)} basePath={basePath} query={keep} timeZone={site.timezone} />
          {more && (
            <div className="mt-4 text-center">
              <Link href={hrefWith(basePath, query, { limit: String(limit + PAGE_SIZE) })} scroll={false} className="text-sm text-accent hover:underline">
                Load more visitors
              </Link>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
