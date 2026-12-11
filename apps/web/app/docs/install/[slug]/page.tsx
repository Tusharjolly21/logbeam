import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/brand-chip";
import { DocsShell } from "@/components/docs/docs-page";
import { COMMON_SECTIONS, GUIDE_GROUPS, GUIDES, guide, guidePath, guidesOfKind } from "@/lib/docs/guides";
import { DOCS_HUB, docsJsonLd, guideMetadata, guideTitle } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const g = guide((await params).slug);
  return g ? guideMetadata(g) : {};
}

/** /docs/install/<framework>: where the tag goes in that framework, then events, options, modes and checking. */
export default async function GuidePage({ params }: { params: Params }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  const title = guideTitle(g);
  const crumbs = [
    { href: "/", label: "LogBeam" },
    { href: DOCS_HUB.path, label: "Docs" },
    { href: guidePath(g), label: g.name },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, crumbs, { title, description: g.description, path: guidePath(g) })) }} />
      <DocsShell
        crumbs={crumbs}
        icon={<BrandMark id={g.mark} size={24} />}
        title={title}
        lead={g.lead}
        sections={[...g.setup, ...COMMON_SECTIONS]}
        aside={
          <nav aria-label="Other guides" className="space-y-6">
            {GUIDE_GROUPS.map((group) => (
              <div key={group.kind}>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{group.title}</p>
                <ul className="mt-3 space-y-1 text-sm">
                  {guidesOfKind(group.kind).map((o) => (
                    <li key={o.slug}>
                      <Link
                        href={guidePath(o)}
                        aria-current={o.slug === g.slug ? "page" : undefined}
                        className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-2 hover:text-ink ${o.slug === g.slug ? "bg-surface-2 text-ink" : "text-muted"}`}
                      >
                        <BrandMark id={o.mark} size={15} />
                        {o.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        }
      />
    </>
  );
}
