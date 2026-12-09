"use client";

import { useRouter } from "next/navigation";
import { Select } from "./select";

export interface PickerOption {
  value: string;
  label: string;
}

/**
 * A dropdown that sets one URL parameter, keeping the others. The choice applies as soon as it
 * changes; the form posts the same value when scripts are off.
 * The empty value is `allLabel` and drops the parameter.
 */
export function ParamPicker({
  action,
  param,
  label,
  allLabel,
  options,
  value,
  keep,
}: {
  action: string;
  param: string;
  /** Names the select for screen readers. */
  label: string;
  allLabel: string;
  options: readonly PickerOption[];
  value: string;
  keep: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const hidden = Object.entries(keep).filter((e): e is [string, string] => e[1] !== undefined && e[0] !== param);
  const id = `picker-${param}`;
  const go = (chosen: string) => {
    const params = new URLSearchParams(hidden);
    if (chosen) params.set(param, chosen);
    router.push(params.size ? `${action}?${params}` : action, { scroll: false });
  };
  return (
    <form method="get" action={action} className="flex items-center gap-2">
      {hidden.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Select key={value} id={id} name={param} aria-label={label} size="sm" defaultValue={value} onChange={go} options={[{ value: "", label: allLabel }, ...options]} className="w-auto min-w-40 max-w-full" />
      <noscript>
        <button type="submit" className="btn btn-sm">
          Apply
        </button>
      </noscript>
    </form>
  );
}
