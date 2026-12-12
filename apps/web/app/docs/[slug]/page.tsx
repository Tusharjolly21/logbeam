import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import { DOCS_HUB, docsJsonLd, topicMetadata } from "@/lib/docs/seo";
import { topic, topicPath, TOPICS } from "@/lib/docs/topics";
import { jsonLdScript } from "@/lib/marketing/seo";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return TOPICS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const t = topic((await params).slug);
  return t ? topicMetadata(t) : {};
}

/** /docs/<topic>: setup beyond the tag (revenue, the server API, imports). */
export default async function TopicDocPage({ params }: { params: Params }) {
  const t = topic((await params).slug);
  if (!t) notFound();
  const crumbs = [
    { href: "/", label: "LogBeam" },
    { href: DOCS_HUB.path, label: "Docs" },
    { href: topicPath(t), label: t.name },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, crumbs, { title: t.title, description: t.description, path: topicPath(t) })) }} />
      <DocsShell
        crumbs={crumbs}
        icon={<Icon name={t.icon} width={22} height={22} aria-hidden />}
        title={t.title}
        lead={t.lead}
        sections={t.sections}
        numbered={t.numbered}
        aside={
          <nav aria-label="More docs">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Beyond the tag</p>
            <ul className="mt-3 space-y-1 text-sm">
              {TOPICS.map((o) => (
                <li key={o.slug}>
                  <Link
                    href={topicPath(o)}
                    aria-current={o.slug === t.slug ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-2 hover:text-ink ${o.slug === t.slug ? "bg-surface-2 text-ink" : "text-muted"}`}
                  >
                    <Icon name={o.icon} width={15} height={15} aria-hidden />
                    {o.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        }
      />
    </>
  );
}
