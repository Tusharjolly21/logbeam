import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ShareFooter, ShareHeader } from "@/components/share/share-chrome";
import { ShareGate } from "@/components/share/share-gate";
import { SharedDashboard } from "@/components/share/shared-dashboard";
import { firstValues } from "@/lib/dashboard/href";
import { isUnlocked, SHARE_UNLOCK_COOKIE } from "@/lib/share-access";
import { shareLinks } from "@/lib/share-links";

export const dynamic = "force-dynamic";

type Params = Promise<{ token: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

// The link is a secret: keep it out of search results and out of Referer headers sent to other sites.
const PRIVATE = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const opened = await shareLinks().open((await params).token);
  // A protected link names nothing until it is opened.
  if (!opened || opened.link.passwordHash) return { title: "Shared analytics · LogBeam", ...PRIVATE };
  const title = `${opened.site.name} analytics · LogBeam`;
  return { title, description: `Live visitor numbers for ${opened.site.domain}, shared with LogBeam.`, ...PRIVATE };
}

/** A site's overview for anyone with its share link: the cards its owner chose, behind a password when there is one. */
export default async function SharedOverviewPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { token } = await params;
  const opened = await shareLinks().open(token);
  if (!opened) notFound();
  const { site, link } = opened;
  const locked = !isUnlocked(link, (await cookies()).get(SHARE_UNLOCK_COOKIE)?.value);
  return (
    <div className="flex min-h-screen flex-col">
      <ShareHeader locked={locked} />
      {locked ? (
        <ShareGate token={token} name={site.name} domain={site.domain} />
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6">
          <SharedDashboard site={site} cards={link.cards} query={firstValues(await searchParams)} basePath={`/share/${token}`} hero />
        </main>
      )}
      <ShareFooter />
    </div>
  );
}
