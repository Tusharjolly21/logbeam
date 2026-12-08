import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { MORE_FEATURES, PAYMENT_PROVIDERS, type IconName, type NamedTool } from "@/lib/marketing/content";
import { BrandChip } from "../brand-chip";
import { IconTile } from "../icon-tile";
import { Icon } from "./icon";
import { AskAiVisual, CrawlerVisual, FunnelVisual, PrivacyVisual, RealtimeVisual, RevenueVisual, TeamVisual } from "./feature-visuals";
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
  className?: string;
}) {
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
            <Feature icon="pulse" tone="green" kicker="Realtime" title="Watch it happen" visual={<RealtimeVisual />}>
              Who is on your site right now, what they are reading, the events they fire and the purchases they make, as it happens.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature icon="shield" tone="teal" kicker="Privacy" title="Private by default" visual={<PrivacyVisual />}>
              Visitors are counted with a hash that changes daily. Nothing personal is kept.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-2">
            <Feature icon="coin" tone="green" kicker="Revenue" title="Know which channel pays" visual={<RevenueVisual />} logos={PAYMENT_PROVIDERS}>
              Connect Stripe, Dodo Payments or Polar. Every sale and refund is tied to the visit that earned it.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature icon="funnel" tone="blue" kicker="Goals and funnels" title="Find where people drop off" visual={<FunnelVisual />}>
              Turn pages and events into goals, then line them up into funnels.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.16}>
            <Feature icon="bot" tone="orange" kicker="AI crawlers" title="See which AI reads you" visual={<CrawlerVisual />}>
              GPTBot, ClaudeBot, PerplexityBot and more, reported from your own server.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-4">
            <Feature icon="sparkle" tone="purple" kicker="MCP server" title="Ask your AI assistant" visual={<AskAiVisual />}>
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
