"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { draftToFilter, MAX_FILTER_TEXT, opsFor } from "@/lib/dashboard/add-filter";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { FILTER_NAMES, FILTER_OP_LABELS } from "@/lib/dashboard/labels";
import { FILTER_DIMENSIONS, filterPatch, isContains, type FilterDimension, type FilterOp } from "@/lib/stats/filters";
import { FilterIcon, PlusIcon } from "./icons";
import { Menu } from "./menu";

export interface FilterSuggestion {
  value: string;
  label: string;
}

/**
 * "Add filter": pick a dimension, how to compare (is, is not, contains, does not contain) and a
 * value, then the page reloads with the filter in its URL. `suggestions` are the values on
 * screen, offered as the value is typed.
 */
export function AddFilter({ basePath, params, suggestions }: { basePath: string; params: SearchParams; suggestions: Partial<Record<FilterDimension, FilterSuggestion[]>> }) {
  const router = useRouter();
  const id = useId();
  const [dimension, setDimension] = useState<FilterDimension>("page");
  const [op, setOp] = useState<FilterOp>("is");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ops = opsFor(dimension);
  const offered = isContains(op) ? [] : (suggestions[dimension] ?? []);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const result = draftToFilter({ dimension, op, value });
    if (!result.ok) return setError(result.error);
    setError(null);
    setValue("");
    e.currentTarget.closest("details")?.removeAttribute("open");
    router.push(hrefWith(basePath, params, filterPatch(result.filter)), { scroll: false });
  };

  return (
    <Menu
      label="Add filter"
      summaryClassName="chip gap-1.5 !border-dashed text-muted transition-colors hover:border-line-strong hover:text-ink group-open:border-line-strong group-open:text-ink"
      summary={
        <>
          <PlusIcon width={13} height={13} aria-hidden />
          Add filter
        </>
      }
      panelClassName="left-0 mt-2 w-80 card p-3 !shadow-[var(--shadow-pop)] max-sm:fixed max-sm:inset-x-4 max-sm:w-auto"
    >
      <form onSubmit={submit} className="space-y-2.5" noValidate>
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
          <FilterIcon width={13} height={13} aria-hidden />
          Show only visits where
        </p>
        <div className="flex gap-2">
          <select
            aria-label="Filter by"
            value={dimension}
            onChange={(e) => {
              const next = e.target.value as FilterDimension;
              setDimension(next);
              if (!opsFor(next).includes(op)) setOp("is");
              setError(null);
            }}
            className="field min-w-0 flex-1 !py-1.5 !text-sm"
          >
            {FILTER_DIMENSIONS.map((d) => (
              <option key={d} value={d}>
                {FILTER_NAMES[d]}
              </option>
            ))}
          </select>
          <select aria-label="Comparison" value={op} onChange={(e) => setOp(e.target.value as FilterOp)} className="field w-auto !py-1.5 !text-sm">
            {ops.map((o) => (
              <option key={o} value={o}>
                {FILTER_OP_LABELS[o]}
              </option>
            ))}
          </select>
        </div>
        <input
          aria-label="Value"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          list={offered.length > 0 ? `${id}-values` : undefined}
          maxLength={MAX_FILTER_TEXT}
          placeholder={isContains(op) ? "Text to look for" : dimension === "country" ? "Country name or code" : "Value"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="field !py-1.5 !text-sm"
        />
        {offered.length > 0 && (
          <datalist id={`${id}-values`}>
            {offered.map((s) => (
              <option key={s.value} value={s.value} label={s.label} />
            ))}
          </datalist>
        )}
        {error && (
          <p id={`${id}-error`} role="alert" className="text-xs text-critical">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-sm w-full justify-center">
          Apply filter
        </button>
      </form>
    </Menu>
  );
}
