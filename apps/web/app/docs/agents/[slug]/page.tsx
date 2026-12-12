import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/brand-chip";
import { DocsShell } from "@/components/docs/docs-page";
import { agent, agentPath, AGENTS, agentSections } from "@/lib/docs/agents";
import { agentCrumbs, agentMetadata, docsJsonLd } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return AGENTS.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const a = agent((await params).slug);
  return a ? agentMetadata(a) : {};
}

const checkedOn = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

/** /docs/agents/<agent>: install LogBeam with it (coding agents), connect it over MCP, what to ask, what it can do. */
export default async function AgentPage({ params }: { params: Params }) {
  const a = agent((await params).slug);
  if (!a) notFound();
  const crumbs = agentCrumbs(a);
  const { sections, numbered } = agentSections(a);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, crumbs, { title: a.title, description: a.description, path: agentPath(a) })) }} />
      <DocsShell
        crumbs={crumbs}
        icon={<BrandMark id={a.mark} size={24} />}
        title={a.title}
        lead={a.lead}
        sections={sections}
        numbered={numbered}
        aside={
          <div className="space-y-6">
            <nav aria-label="Other agents">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">AI agents</p>
              <ul className="mt-3 space-y-1 text-sm">
                {AGENTS.map((o) => (
                  <li key={o.slug}>
                    <Link
                      href={agentPath(o)}
                      aria-current={o.slug === a.slug ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-2 hover:text-ink ${o.slug === a.slug ? "bg-surface-2 text-ink" : "text-muted"}`}
                    >
                      <BrandMark id={o.mark} size={15} />
                      {o.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="text-xs leading-relaxed text-muted">
              <p className="font-semibold uppercase tracking-[0.08em]">Sources</p>
              <p className="mt-2">{a.name} settings follow its own docs, read on {checkedOn(a.checked)}. Menus and file names change, so check them if a step looks different.</p>
              <ul className="mt-2 space-y-1">
                {a.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} rel="noopener nofollow" className="text-accent underline-offset-4 hover:underline">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        }
      />
    </>
  );
}
