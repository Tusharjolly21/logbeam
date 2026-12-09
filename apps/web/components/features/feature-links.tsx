import Link from "next/link";
import { FEATURES, featurePath } from "@/lib/features/pages";
import { IconTile } from "../icon-tile";
import { Icon } from "../landing/icon";

/**
 * A row of links to every feature page, for the docs, tools and comparison pages, so search engines
 * (and readers) can reach each feature from anywhere on the public site.
 */
export function FeatureLinks({ title = "What LogBeam does", exclude, className = "" }: { title?: string; exclude?: string; className?: string }) {
  return (
    <nav aria-label={title} className={className}>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Icon name="sparkle" width={15} height={15} aria-hidden />
        {title}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
        {FEATURES.filter((f) => f.slug !== exclude).map((f) => (
          <li key={f.slug}>
            <Link href={featurePath(f)} className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface-1 pl-1.5 pr-3.5 text-muted transition-colors hover:border-line-strong hover:text-ink">
              <IconTile tone={f.tone} size="sm" className="!size-6 !rounded-full">
                <Icon name={f.icon} />
              </IconTile>
              {f.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
