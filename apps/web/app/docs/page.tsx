import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { CodeBlock } from "@/components/code-block";
import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import { AGENTS, AGENTS_HUB, agentPath } from "@/lib/docs/agents";
import { COMMON_SECTIONS, GUIDE_GROUPS, guidePath, guidesOfKind, SCRIPT_TAG } from "@/lib/docs/guides";
import { DOCS_HUB, docsHubMetadata, docsJsonLd } from "@/lib/docs/seo";
import { topicPath, TOPICS } from "@/lib/docs/topics";
import { jsonLdScript } from "@/lib/marketing/seo";

export const metadata = docsHubMetadata();

const CRUMBS = [
  { href: "/", label: "LogBeam" },
  { href: DOCS_HUB.path, label: "Docs" },
];

/** /docs: the tag, a guide per framework, and what every install shares (events, options, modes, checking). */
export default function DocsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, CRUMBS)) }} />
      <DocsShell
        crumbs={CRUMBS}
        icon={<Icon name="code" width={22} height={22} aria-hidden />}
        title={DOCS_HUB.title}
        lead={DOCS_HUB.lead}
        sections={COMMON_SECTIONS}
        intro={
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr] [&>*]:min-w-0">
            <div>
              <h2 className="text-sm font-semibold text-ink">Quick start</h2>
              <p className="mt-1 text-sm text-muted">Paste this into the head of every page. Your site&apos;s settings in LogBeam show it with your key filled in.</p>
              <div className="mt-4">
                <CodeBlock label="In your page's <head>" text={SCRIPT_TAG} />
              </div>
            </div>
            <div className="space-y-8">
              {GUIDE_GROUPS.map((group) => (
                <div key={group.kind}>
                  <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
                  <ul className="mt-4 grid grid-cols-2 gap-2.5">
                    {guidesOfKind(group.kind).map((g) => (
                      <li key={g.slug} className="min-w-0">
                        <Link href={guidePath(g)} className="flex min-w-0 items-center gap-3 rounded-[14px] border border-line bg-surface-1 px-3.5 py-3 text-sm font-medium transition-colors hover:border-line-strong">
                          <BrandMark id={g.mark} size={18} />
                          <span className="truncate">{g.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  <Link href={AGENTS_HUB.path} className="hover:underline">
                    Install it with your AI agent
                  </Link>
                </h2>
                <ul className="mt-4 grid grid-cols-2 gap-2.5">
                  {AGENTS.filter((a) => a.codes).map((a) => (
                    <li key={a.slug} className="min-w-0">
                      <Link href={agentPath(a)} className="flex min-w-0 items-center gap-3 rounded-[14px] border border-line bg-surface-1 px-3.5 py-3 text-sm font-medium transition-colors hover:border-line-strong">
                        <BrandMark id={a.mark} size={18} />
                        <span className="truncate">{a.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink">Beyond the tag</h2>
                <ul className="mt-4 grid grid-cols-2 gap-2.5">
                  {TOPICS.map((t) => (
                    <li key={t.slug} className="min-w-0">
                      <Link href={topicPath(t)} className="flex min-w-0 items-center gap-3 rounded-[14px] border border-line bg-surface-1 px-3.5 py-3 text-sm font-medium transition-colors hover:border-line-strong">
                        <Icon name={t.icon} width={18} height={18} aria-hidden />
                        <span className="truncate">{t.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        }
      />
    </>
  );
}
