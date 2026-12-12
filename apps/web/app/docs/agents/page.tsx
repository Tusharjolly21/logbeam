import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import { AGENTS, AGENTS_HUB, agentPath } from "@/lib/docs/agents";
import { agentCrumbs, agentsHubMetadata, docsJsonLd } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";

export const metadata = agentsHubMetadata();

/** /docs/agents: one card per AI agent, coding agents first. */
export default function AgentsHubPage() {
  const crumbs = agentCrumbs();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, crumbs)) }} />
      <DocsShell
        crumbs={crumbs}
        icon={<Icon name="assistant" width={22} height={22} aria-hidden />}
        title={AGENTS_HUB.title}
        lead={AGENTS_HUB.lead}
        sections={[]}
        intro={
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {AGENTS.map((a) => (
              <li key={a.slug} className="min-w-0">
                <Link href={agentPath(a)} className="flex h-full min-w-0 flex-col gap-2 rounded-[14px] border border-line bg-surface-1 p-4 transition-colors hover:border-line-strong">
                  <span className="flex min-w-0 items-center gap-3 text-sm font-medium text-ink">
                    <BrandMark id={a.mark} size={18} />
                    <span className="truncate">{a.name}</span>
                  </span>
                  <span className="text-sm text-muted">{a.codes ? "Install with one prompt, then ask about your traffic." : "Connect by signing in, then ask about your traffic."}</span>
                </Link>
              </li>
            ))}
          </ul>
        }
      />
    </>
  );
}
