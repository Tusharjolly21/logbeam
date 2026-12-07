"use client";

import { useRouter } from "next/navigation";

export interface PickerOption {
  value: string;
  label: string;
}

/**
 * A select that sets one URL parameter, keeping the others. A plain GET form, so it works without
 * JavaScript (the Apply button); with JavaScript the choice applies as soon as it changes.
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
  return (
    <form
      method="get"
      action={action}
      className="flex items-center gap-2"
      onChange={(e) => {
        const params = new URLSearchParams(hidden);
        const chosen = (e.currentTarget.elements.namedItem(param) as HTMLSelectElement).value;
        if (chosen) params.set(param, chosen);
        router.push(params.size ? `${action}?${params}` : action, { scroll: false });
      }}
    >
      {hidden.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} name={param} defaultValue={value} key={value} className="field w-auto max-w-full py-1.5 text-sm">
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="btn btn-sm">
          Apply
        </button>
      </noscript>
    </form>
  );
}
