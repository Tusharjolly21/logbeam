"use client";

import { useRouter } from "next/navigation";

/**
 * Provider filter for the AI crawlers report. A plain GET form, so it works without JavaScript
 * (the Apply button); with JavaScript the choice applies as soon as it changes.
 */
export function ProviderPicker({ action, providers, value, keep }: { action: string; providers: string[]; value: string; keep: Record<string, string | undefined> }) {
  const router = useRouter();
  const hidden = Object.entries(keep).filter((e): e is [string, string] => e[1] !== undefined && e[0] !== "provider");
  return (
    <form
      method="get"
      action={action}
      className="flex items-center gap-2"
      onChange={(e) => {
        const params = new URLSearchParams(hidden);
        const chosen = (e.currentTarget.elements.namedItem("provider") as HTMLSelectElement).value;
        if (chosen) params.set("provider", chosen);
        router.push(params.size ? `${action}?${params}` : action, { scroll: false });
      }}
    >
      {hidden.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label htmlFor="crawler-provider" className="sr-only">
        Provider
      </label>
      <select id="crawler-provider" name="provider" defaultValue={value} key={value} className="field py-1.5 text-sm">
        <option value="">All providers</option>
        {providers.map((p) => (
          <option key={p} value={p}>
            {p}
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
