import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRightIcon } from "@/components/icons";
import { LaunchBody } from "@/components/launch/launch-body";
import { LaunchHero } from "@/components/launch/launch-hero";
import { Logo, LogoMark } from "@/components/logo";
import { SiteIcon } from "@/components/site-icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { recapFor, recapSentence } from "@/lib/launches";

export const dynamic = "force-dynamic";

type Params = Promise<{ token: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const recap = await recapFor((await params).token).catch(() => null);
  if (!recap) return { title: "Launch recap · LogBeam", robots: { index: false, follow: false } };
  const title = `${recap.launch.name} · ${recap.site.name}`;
  const description = recapSentence(recap.launch, recap.room);
  return {
    title: `${title} · LogBeam`,
    description,
    // The link is a secret the owner hands out: previews work, search engines stay away.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { type: "article", siteName: "LogBeam", title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** A launch's recap for anyone with its link: the room's numbers, frozen at the end, under the LogBeam name. */
export default async function RecapPage({ params }: { params: Params }) {
  const { token } = await params;
  const now = new Date();
  const recap = await recapFor(token, now);
  if (!recap) notFound();
  const { launch, site, room } = recap;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo href="/" />
            <span className="hidden select-none text-line-strong sm:inline" aria-hidden>
              /
            </span>
            <span className="hidden text-sm font-medium text-muted sm:inline">Launch recap</span>
          </div>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl space-y-5 px-4 pb-10 pt-6 sm:px-6">
        <LaunchHero
          launch={launch}
          timeZone={site.timezone}
          sentence={recapSentence(launch, room)}
          now={now}
          eyebrow={
            <span className="mb-1.5 inline-flex items-center gap-2 text-sm font-medium text-muted">
              <SiteIcon domain={site.domain} size={20} remote={remoteIconsEnabled()} />
              {site.name}
              {site.name !== site.domain && <span className="font-normal">{site.domain}</span>}
            </span>
          }
        />
        <LaunchBody launch={launch} room={room} timeZone={site.timezone} />
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
        <Link href="/" className="card group relative flex flex-col items-start justify-between gap-4 overflow-hidden p-5 sm:flex-row sm:items-center">
          <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-accent opacity-[0.08] blur-3xl" />
          <span className="relative flex items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-ink text-surface-1">
              <LogoMark height="18px" />
            </span>
            <span>
              <span className="block font-display text-base font-semibold tracking-tight">Made with LogBeam</span>
              <span className="block text-sm text-muted">Privacy-friendly analytics with a live room for launch day. No cookies, no banner.</span>
            </span>
          </span>
          <span className="relative inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-accent">
            Run your own launch room
            <ArrowRightIcon width={14} height={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </footer>
    </>
  );
}
