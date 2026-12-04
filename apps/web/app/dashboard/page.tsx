import { BarList } from "@/components/bar-list";
import { OverviewChart } from "@/components/overview-chart";
import { RangePicker } from "@/components/range-picker";
import { UsageBanner } from "@/components/usage-banner";
import Link from "next/link";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { resolveRange } from "@/lib/range";
import { getStatsSource, loadOverview } from "@/lib/stats";
import { logout } from "../login/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function DashboardPage({ searchParams }: { searchParams: Search }) {
  const [user, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  const sp = await searchParams;
  const range = resolveRange({ range: one(sp.range), from: one(sp.from), to: one(sp.to) });

  const siteId = process.env.LOGBEAM_SITE_ID ?? "demo";
  const siteName = process.env.LOGBEAM_SITE_NAME ?? siteId;
  const demo = !process.env.CLICKHOUSE_URL && process.env.LOGBEAM_DEMO_DATA === "1";

  let overview: Awaited<ReturnType<typeof loadOverview>> | null = null;
  let error: string | null = null;
  try {
    overview = await loadOverview(getStatsSource(), siteId, range);
  } catch (e) {
    console.error("dashboard query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load analytics data. Check the server logs.";
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="text-lg font-semibold tracking-tight">LogBeam</span>
          <span className="text-muted">/</span>
          <h1 className="font-medium">{siteName}</h1>
          {demo && <span className="rounded bg-accent/10 px-1.5 py-0.5 text-xs font-medium text-accent">Sample data</span>}
        </div>
        <form action={logout} className="flex items-center gap-3 text-sm text-muted">
          <Link href="/billing" className="hover:text-ink">
            Billing
          </Link>
          <span className="hidden sm:inline" title={workspace.name}>
            {user.email}
          </span>
          <button type="submit" className="hover:text-ink">
            Log out
          </button>
        </form>
      </header>

      <UsageBanner workspaceId={workspace.id} />

      <div className="mb-4">
        <RangePicker range={range} />
      </div>

      {error || !overview ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          {error}
        </div>
      ) : (
        <div className="space-y-4">
          <OverviewChart series={overview.series} summary={overview.summary} previous={overview.previous} interval={range.interval} />
          <div className="grid gap-4 md:grid-cols-2">
            <BarList title="Top pages" keyLabel="Page" rows={overview.topPages} emptyKey="(unknown)" />
            <BarList title="Top referrers" keyLabel="Source" rows={overview.topReferrers} emptyKey="Direct / none" />
          </div>
        </div>
      )}
    </div>
  );
}
