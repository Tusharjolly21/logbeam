import Link from "next/link";
import { CheckIcon, ChevronDownIcon, GridIcon, PlusIcon } from "./icons";
import { Menu } from "./menu";
import { SiteIcon } from "./site-icon";
import { remoteIconsEnabled } from "@/lib/icons/fetch";

/**
 * Site picker in the header. Opens without JavaScript; the client part only closes it on outside click.
 * `current` is null on the All websites page. With two or more sites it also links to that page.
 */
export function SiteSwitcher({ current, sites }: { current: { id: string; name: string; domain: string } | null; sites: { id: string; name: string; domain: string }[] }) {
  const showAll = sites.length > 1;
  const remote = remoteIconsEnabled();
  return (
    <Menu
      label="Switch site"
      summaryClassName="flex items-center gap-2 rounded-xl border border-transparent px-2.5 py-1.5 text-sm font-medium transition-colors hover:border-line hover:bg-surface-1 group-open:border-line group-open:bg-surface-1"
      summary={
        <>
          {current ? <SiteIcon domain={current.domain} size={22} remote={remote} /> : <GridIcon className="text-muted" />}
          <span className="max-w-28 truncate min-[420px]:max-w-40 sm:max-w-56">{current?.name ?? "All websites"}</span>
          <ChevronDownIcon className="text-muted transition-transform group-open:rotate-180" width={14} height={14} />
        </>
      }
      panelClassName="left-0 mt-2 w-72 card p-1.5 !shadow-[var(--shadow-pop)]"
    >
      {showAll && (
        <div className="mb-1 border-b border-line pb-1">
          <Link
            href="/dashboard"
            aria-current={current ? undefined : "page"}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-0 aria-[current]:bg-accent/10"
          >
            <GridIcon className="text-muted" /> <span className="flex-1">All websites</span>
            {!current && <CheckIcon className="shrink-0 text-accent" />}
          </Link>
        </div>
      )}
      <ul className="max-h-80 overflow-auto">
        {sites.map((s) => (
          <li key={s.id}>
            <Link
              href={`/dashboard/${s.id}`}
              aria-current={s.id === current?.id ? "page" : undefined}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-surface-0 aria-[current]:bg-accent/10"
            >
              <SiteIcon domain={s.domain} size={24} remote={remote} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.name}</span>
                {s.name !== s.domain && <span className="block truncate text-xs text-muted">{s.domain}</span>}
              </span>
              {s.id === current?.id && <CheckIcon className="shrink-0 text-accent" />}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-1 border-t border-line pt-1">
        <Link href="/sites/new" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-surface-0">
          <PlusIcon /> Add a site
        </Link>
      </div>
    </Menu>
  );
}
