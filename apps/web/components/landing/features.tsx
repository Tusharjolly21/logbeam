import type { ReactNode } from "react";
import { MORE_FEATURES } from "@/lib/marketing/content";
import { CheckIcon } from "../icons";
import { AskAiVisual, CrawlerVisual, FunnelVisual, PrivacyVisual, RealtimeVisual, RevenueVisual, TeamVisual } from "./feature-visuals";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

function Feature({ kicker, title, children, visual, className = "" }: { kicker: string; title: string; children: ReactNode; visual: ReactNode; className?: string }) {
  return (
    <article className={`card flex h-full flex-col p-6 sm:p-7 ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-accent">{kicker}</p>
      <h3 className="mt-2 font-display text-xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted">{children}</p>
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
            <Feature kicker="Realtime" title="Watch it happen" visual={<RealtimeVisual />}>
              Who is on your site right now, what they are reading, the events they fire and the purchases they make, as it happens.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature kicker="Privacy" title="Private by default" visual={<PrivacyVisual />}>
              Visitors are counted with a hash that changes daily. Nothing personal is kept.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-2">
            <Feature kicker="Revenue" title="Know which channel pays" visual={<RevenueVisual />}>
              Connect Stripe, Dodo Payments or Polar. Every sale and refund is tied to the visit that earned it.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature kicker="Goals and funnels" title="Find where people drop off" visual={<FunnelVisual />}>
              Turn pages and events into goals, then line them up into funnels.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.16}>
            <Feature kicker="AI crawlers" title="See which AI reads you" visual={<CrawlerVisual />}>
              GPTBot, ClaudeBot, PerplexityBot and more, reported from your own server.
            </Feature>
          </Reveal>

          <Reveal className="lg:col-span-4">
            <Feature kicker="MCP server" title="Ask your AI assistant" visual={<AskAiVisual />}>
              Connect Claude, Claude Code, Cursor or any MCP client and ask about your traffic in plain words. Tokens can be read only, or allowed to add goals, funnels and chart notes.
            </Feature>
          </Reveal>
          <Reveal className="lg:col-span-2" delay={0.08}>
            <Feature kicker="Teams" title="Bring your team" visual={<TeamVisual />}>
              Invite people as admins or viewers, and send everyone a weekly or monthly email report.
            </Feature>
          </Reveal>
        </div>

        <Reveal>
          <ul className="mt-14 grid gap-x-8 gap-y-3 text-[0.9375rem] sm:grid-cols-2 lg:grid-cols-3">
            {MORE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5">
                <CheckIcon width={16} height={16} strokeWidth={2} className="mt-0.5 shrink-0 text-accent" />
                {f}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
