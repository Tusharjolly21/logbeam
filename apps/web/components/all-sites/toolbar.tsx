import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { SORTS, type ViewOptions } from "@/lib/all-sites/view";
import { GridIcon, ListIcon, SearchIcon } from "../icons";
import { Segmented } from "../segmented";

/** Kept as hidden fields when the search form is sent, so searching does not reset the range or sort. */
const KEPT = ["range", "from", "to", "sort", "view"] as const;

/** Search, sort and grid/list switch. Plain links and a GET form, so it all works without JavaScript. */
export function AllSitesToolbar({ basePath, params, options }: { basePath: string; params: SearchParams; options: ViewOptions }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <form action={basePath} method="get" role="search" className="relative w-full sm:w-64">
        {KEPT.map((k) => params[k] && <input key={k} type="hidden" name={k} value={params[k]} />)}
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input type="search" name="q" defaultValue={options.q} placeholder="Search sites" aria-label="Search sites" maxLength={100} className="field !py-1.5 !pl-9 !text-sm" />
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Sort sites by" items={SORTS.map((s) => ({ key: s.key, label: s.label, href: hrefWith(basePath, params, { sort: s.key === "visitors" ? null : s.key }) }))} value={options.sort} />
        <Segmented
          label="Layout"
          items={[
            { key: "grid", label: "Grid", icon: <GridIcon />, href: hrefWith(basePath, params, { view: null }) },
            { key: "list", label: "List", icon: <ListIcon />, href: hrefWith(basePath, params, { view: "list" }) },
          ]}
          value={options.layout}
        />
      </div>
    </div>
  );
}
