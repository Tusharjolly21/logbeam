import Link from "next/link";

/** Native <details> menu: works without JavaScript and needs no client state. */
export function SiteSwitcher({ current, sites }: { current: { id: string; name: string }; sites: { id: string; name: string; domain: string }[] }) {
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1 font-medium hover:bg-surface-0 [&::-webkit-details-marker]:hidden">
        <span className="max-w-56 truncate">{current.name}</span>
        <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className="text-muted transition-transform group-open:rotate-180">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="absolute left-0 z-20 mt-1 w-72 rounded-lg border border-line bg-surface-1 p-1 shadow-lg">
        <ul className="max-h-80 overflow-auto">
          {sites.map((s) => (
            <li key={s.id}>
              <Link
                href={`/dashboard/${s.id}`}
                aria-current={s.id === current.id ? "page" : undefined}
                className={`block rounded-md px-3 py-2 text-sm hover:bg-surface-0 ${s.id === current.id ? "font-medium" : ""}`}
              >
                <span className="block truncate">{s.name}</span>
                {s.name !== s.domain && <span className="block truncate text-xs text-muted">{s.domain}</span>}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-line pt-1">
          <Link href="/sites/new" className="block rounded-md px-3 py-2 text-sm text-accent hover:bg-surface-0">
            + Add a site
          </Link>
        </div>
      </div>
    </details>
  );
}
