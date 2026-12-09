"use client";

import { useId, useMemo, useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CopyButton } from "@/components/copy-button";
import { IconField } from "@/components/icon-field";
import { Icon } from "@/components/landing/icon";
import { buildUtmUrl, EMPTY_UTM, REQUIRED_FIELDS, UTM_FIELD_INFO, UTM_FIELDS, UTM_PRESETS, utmErrorText, type UtmField, type UtmPreset, type UtmValues } from "@/lib/tools/utm";

function PresetMark({ preset }: { preset: UtmPreset }) {
  if (preset.mark) return <BrandMark id={preset.mark} size={16} />;
  return <Icon name={preset.icon ?? "link"} width={16} height={16} aria-hidden />;
}

/**
 * The UTM builder: a page address, a preset for where the link will be posted, the five tags, and the
 * finished link with a copy button. Everything happens in the browser; nothing is sent anywhere.
 * Errors show only for fields someone has touched, so an empty form isn't shouting.
 */
export function UtmBuilder() {
  const id = useId();
  const [page, setPage] = useState("");
  const [values, setValues] = useState<UtmValues>(EMPTY_UTM);
  const [preset, setPreset] = useState<string | null>(null);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const result = useMemo(() => buildUtmUrl(page, values), [page, values]);
  const errors = result.ok ? [] : result.errors;
  const touch = (name: string) => setTouched((t) => (t.has(name) ? t : new Set(t).add(name)));
  const show = (name: string) => touched.has(name) && errors.find((e) => e === name || (name === "page" && (e === "missing_url" || e === "bad_url")));

  const set = (f: UtmField, v: string) => {
    setValues((s) => ({ ...s, [f]: v }));
    if (f === "utm_source" || f === "utm_medium") setPreset(null);
  };
  const pick = (p: UtmPreset) => {
    setPreset(p.id);
    setValues((s) => ({ ...s, utm_source: p.source, utm_medium: p.medium }));
  };

  const pageError = show("page");
  return (
    <section aria-label="UTM builder" className="card mt-10 grid gap-8 p-5 sm:p-7 lg:grid-cols-[1.15fr_1fr] [&>*]:min-w-0">
      <div className="space-y-5">
        <label className="block">
          <span className="text-sm font-medium">Page address</span>
          <IconField icon={<Icon name="globe" />}>
            <input
              type="text"
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              placeholder="example.com/pricing"
              value={page}
              onChange={(e) => setPage(e.target.value)}
              onBlur={() => touch("page")}
              aria-invalid={Boolean(pageError)}
              aria-describedby={pageError ? `${id}-page-err` : undefined}
              className="field"
            />
          </IconField>
          {pageError && (
            <span id={`${id}-page-err`} className="mt-1 block text-xs text-critical">
              {utmErrorText(pageError)}
            </span>
          )}
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Where will you post it?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {UTM_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={preset === p.id}
                onClick={() => pick(p)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  preset === p.id ? "border-accent bg-[var(--accent-wash)] text-ink" : "border-line bg-surface-1 text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <PresetMark preset={p} />
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {UTM_FIELDS.map((f) => {
            const info = UTM_FIELD_INFO[f];
            const required = REQUIRED_FIELDS.includes(f);
            const err = show(f);
            return (
              <label key={f} className={`block ${f === "utm_campaign" ? "sm:col-span-2" : ""}`}>
                <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
                  {info.label}
                  <code className="font-mono text-[0.7rem] font-normal text-muted">{f}</code>
                </span>
                <IconField icon={<Icon name={info.icon} />}>
                  <input
                    type="text"
                    spellCheck={false}
                    placeholder={info.example}
                    value={values[f]}
                    onChange={(e) => set(f, e.target.value)}
                    onBlur={() => touch(f)}
                    required={required}
                    aria-invalid={Boolean(err)}
                    aria-describedby={`${id}-${f}-hint`}
                    className="field"
                  />
                </IconField>
                <span id={`${id}-${f}-hint`} className={`mt-1 block text-xs ${err ? "text-critical" : "text-muted"}`}>
                  {err ? utmErrorText(err) : info.hint}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col lg:sticky lg:top-24 lg:self-start">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Icon name="link" width={15} height={15} className="text-muted" aria-hidden />
          Your link
        </h2>
        <div className="inset mt-2 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2">
            <span className="text-xs font-medium text-muted">{result.ok ? "Ready to copy" : "Fill in the address, source, medium and campaign"}</span>
            {result.ok && <CopyButton text={result.url} label="Copy link" />}
          </div>
          <output aria-live="polite" className="block min-h-[7.5rem] break-all p-3.5 font-mono text-[0.8rem] leading-relaxed">
            {result.ok ? result.url : <span className="text-muted">https://example.com/pricing?utm_source=…&amp;utm_medium=…&amp;utm_campaign=…</span>}
          </output>
        </div>
        <p className="mt-3 flex gap-2 text-xs leading-relaxed text-muted">
          <Icon name="lock" width={14} height={14} className="mt-px shrink-0" aria-hidden />
          Built in your browser. Values are lower-cased and spaces become hyphens, so one campaign is always one row in your reports.
        </p>
      </div>
    </section>
  );
}
