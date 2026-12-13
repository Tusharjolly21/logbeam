import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { SearchIcon } from "../icons";
import { Segmented } from "../segmented";

/**
 * Search box and filter switch over an admin list. A GET form and plain links, so it works without JavaScript and the
 * address keeps the view (the CSV download uses the same address).
 */
export function AdminToolbar({
  basePath,
  params,
  query,
  placeholder,
  filters,
  filter,
}: {
  basePath: string;
  params: SearchParams;
  query: string;
  placeholder: string;
  filters: readonly { key: string; label: string; count: number }[];
  filter: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <form
        action={basePath}
        method="get"
        role="search"
        className="relative w-full sm:w-72"
      >
        {params.show && <input type="hidden" name="show" value={params.show} />}
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          className="field !py-1.5 !pl-9 !text-sm"
        />
      </form>
      <Segmented
        label="Show"
        scroll
        className="max-w-full"
        items={filters.map((f) => ({
          key: f.key,
          label: `${f.label} ${f.count}`,
          href: hrefWith(basePath, params, {
            show: f.key === "all" ? null : f.key,
          }),
        }))}
        value={filter}
      />
    </div>
  );
}
