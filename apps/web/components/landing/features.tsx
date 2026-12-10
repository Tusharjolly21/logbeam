import Link from "next/link";
import type { ReactNode } from "react";
import { feature, featurePath } from "@/lib/features/pages";
import type { Tone } from "@/lib/dashboard/marks";
import { MORE_FEATURES, PAYMENT_PROVIDERS, type IconName, type NamedTool } from "@/lib/marketing/content";
import { BrandChip } from "../brand-chip";
import { IconTile } from "../icon-tile";
import { Icon } from "./icon";
import { AskAiVisual, CrawlerVisual, FunnelVisual, GoogleSearchVisual, PrivacyVisual, RealtimeVisual, RevenueVisual, TeamVisual } from "./feature-visuals";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

function Feature({
  icon,
  tone,
  kicker,
  title,
  children,
  visual,
  logos,
  page,
  className = "",
}: {
  icon: IconName;
  tone: Tone;
  kicker: string;
  title: string;
  children: ReactNode;
  visual: ReactNode;
  /** Products the feature works with, shown as logo chips under the text. */
  logos?: readonly NamedTool[];
  /** Slug of the feature's own page, linked under the text with its search phrase. */
  page?: string;
  className?: string;
}) {
  const more = page ? feature(page) : undefined;
  return (
    <article className={`card flex h-full flex-col p-6 sm:p-7 ${className}`}>
      <div className="flex items-center gap-2.5">
        <IconTile tone={tone} size="sm">
          <Icon name={icon} />
        </IconTile>
        <p className="text-[0.8125rem] font-medium text-muted">{kicker}</p>
      </div>
      <h3 className="mt-4 font-display text-xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted">{children}</p>
      {more && (
        <Link href={featurePath(more)} className="group/more mt-2 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-accent">
          Learn about {more.keyword}
          <Icon name="arrow" width={13} height={13} aria-hidden className="transition-transform duration-300 group-hover/more:translate-x-0.5" />
        </Link>
      )}
      {logos && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {logos.map((l) => (
            <BrandChip key={l.label} id={l.id} label={l.label} />
          ))}
        </div>
      )}
      {visual}
    </article>
  );
}

/** The bento grid of headline features, each with a small live demo, then the long tail as a checklist. */
export function Features() {
  return (
    <section id="features" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading kicker="Features" title="Everything you need to grow. Nothing that slows your site.">
          From the first page view to the paid invoice, in one calm dashboard. Every feature is on every plan.
        </SectionHeading>

        <div className="mt-14 grid gap-4 lg:grid-cols-6 [&>*]:min-w-0">
          <Reveal className="lg:col-span-4">
            <Feature icon="pulse" tone="green" kicker="Realtime" page="realtime-analytics" title="Watch it happen" visual={<RealtimeVisual />}>
              Who is on your site right now, what they are reading and the events they fire, as it happens.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature icon="shield" tone="teal" kicker="Privacy" page="cookieless-analytics" title="Private by default" visual={<PrivacyVisual />}>
              Visitors are counted with a hash that changes daily. Nothing personal is kept.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-2">
            <Feature icon="coin" tone="green" kicker="Revenue" page="revenue-attribution" title="Know which channel pays" visual={<RevenueVisual />} logos={PAYMENT_PROVIDERS}>
              Connect Stripe, Dodo Payments or Polar. Every sale and refund is tied to the visit that earned it.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature icon="funnel" tone="blue" kicker="Goals and funnels" page="funnel-analysis" title="Find where people drop off" visual={<FunnelVisual />}>
              Turn pages and events into goals, then line them up into funnels.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.16}>
            <Feature icon="bot" tone="orange" kicker="AI crawlers" page="ai-crawler-tracking" title="See which AI reads you" visual={<CrawlerVisual />}>
              GPTBot, ClaudeBot, PerplexityBot and more, reported from your own server.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-6">
            <Feature
              icon="chart"
              tone="blue"
              kicker="Google Search Console"
              title="See your Google searches and AI answers"
              visual={<GoogleSearchVisual />}
              logos={[{ id: "google", label: "Google Search Console" }]}
            >
              Connect Google Search Console to a site to see the searches that show it, your clicks and positions, and how often Google&apos;s AI Overviews and AI Mode use your pages. LogBeam asks Google for read-only access to that site&apos;s Search Console data and uses it only to show these reports to you and your team. It never changes anything in Search Console.{" "}
              <Link href="/privacy#google" className="font-medium text-accent hover:underline">
                How LogBeam handles Google data
              </Link>
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-4">
            <Feature icon="assistant" tone="purple" kicker="MCP server" page="mcp-analytics" title="Ask your AI assistant" visual={<AskAiVisual />}>
              Connect Claude, Claude Code, Cursor or any MCP client and ask about your traffic in plain words. Tokens can be read only, or allowed to add goals, funnels and chart notes.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature icon="people" tone="red" kicker="Teams" title="Bring your team" visual={<TeamVisual />}>
              Invite people as admins or viewers, and send everyone a weekly or monthly email report.
            </Feature>
          </Reveal>
        </div>

        <Reveal>
          <h3 className="mt-20 text-center font-display text-lg font-semibold tracking-tight">And everything around it</h3>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MORE_FEATURES.map((f) => (
              <li key={f.title} className="group flex items-start gap-3.5 rounded-[18px] border border-line bg-surface-1 p-4 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)]">
                <IconTile className="transition-colors duration-300 group-hover:text-accent">
                  <Icon name={f.icon} />
                </IconTile>
                <div className="min-w-0">
                  <div className="font-medium">{f.title}</div>
                  <div className="mt-0.5 text-sm leading-snug text-muted">{f.body}</div>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
