import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmbedCredit } from "@/components/share/share-chrome";
import { SharedDashboard } from "@/components/share/shared-dashboard";
import { SiteIcon } from "@/components/site-icon";
import { firstValues } from "@/lib/dashboard/href";
import { embedTheme } from "@/lib/share-ui";
import { shareLinks } from "@/lib/share-links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics by LogBeam", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * The shared dashboard for another site's frame (next.config.ts lets only this path be framed). It exists only while
 * the owner has embedding on, which a password turns off, so a protected link is never framed.
 */
export default async function SharedEmbedPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Search }) {
  const { token } = await params;
  const opened = await shareLinks().open(token);
  if (!opened || !opened.link.embed || opened.link.passwordHash !== null) notFound();
  const { site, link } = opened;
  const query = firstValues(await searchParams);
  const theme = embedTheme(query.theme);
  return (
    <main className="min-h-screen bg-transparent p-3 sm:p-4">
      {theme !== "auto" && <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.theme=${JSON.stringify(theme)}` }} />}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <SiteIcon domain={site.domain} size={24} />
          <span className="truncate text-sm font-medium">{site.name}</span>
        </div>
        <EmbedCredit />
      </div>
      <SharedDashboard site={site} cards={link.cards} query={query} basePath={`/share/${token}/embed`} />
    </main>
  );
}
