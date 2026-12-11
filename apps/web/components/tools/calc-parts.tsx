"use client";

import { useId, type ReactNode } from "react";
import { IconField } from "@/components/icon-field";
import { Icon } from "@/components/landing/icon";
import type { IconName } from "@/lib/marketing/content";

/** The card every calculator sits in: the inputs on the left, the answer on the right (stacked on phones). */
export function CalcCard({ label, inputs, result }: { label: string; inputs: ReactNode; result: ReactNode }) {
  return (
    <section aria-label={label} className="card mt-10 grid gap-8 p-5 sm:p-7 lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
      <div className="space-y-5">{inputs}</div>
      <div className="flex flex-col lg:sticky lg:top-24 lg:self-start">{result}</div>
    </section>
  );
}

/**
 * A number field with a line icon, a hint under it, and the hint swapped for the error when the value is wrong.
 * Text input with a numeric keyboard, so "12,000" can be typed and pasted as people write it.
 */
export function NumberField({
  label,
  icon,
  value,
  onChange,
  hint,
  error,
  placeholder,
  suffix,
  decimal = false,
}: {
  label: string;
  icon: IconName;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  suffix?: string;
  decimal?: boolean;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <IconField icon={<Icon name={icon} />}>
        <input
          type="text"
          inputMode={decimal ? "decimal" : "numeric"}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`field tabular-nums ${suffix ? "!pr-10" : ""}`}
        />
        {suffix && (
          <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">
            {suffix}
          </span>
        )}
      </IconField>
      {note && (
        <span id={`${id}-note`} className={`mt-1 block text-xs ${error ? "text-critical" : "text-muted"}`}>
          {note}
        </span>
      )}
    </label>
  );
}

/** A heading over a group of fields, such as "Version A". */
export function FieldGroup({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="flex items-center gap-2 text-sm font-semibold text-ink">
        {icon}
        {title}
      </legend>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** The answer panel: a titled inset box with a live region, so screen readers hear new results. */
export function ResultPanel({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <>
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <Icon name={icon} width={15} height={15} className="text-muted" aria-hidden />
        {title}
      </h2>
      <output aria-live="polite" className="inset mt-2 block p-5">
        {children}
      </output>
      <p className="mt-3 flex gap-2 text-xs leading-relaxed text-muted">
        <Icon name="lock" width={14} height={14} className="mt-px shrink-0" aria-hidden />
        Worked out in your browser. Nothing you type leaves this page.
      </p>
    </>
  );
}

/** One figure in the answer: a small label over a large number, with an optional line under it. */
export function Figure({ label, value, sub, large = false }: { label: string; value: string; sub?: ReactNode; large?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={`mt-1 font-display font-semibold tabular-nums tracking-tight text-ink ${large ? "text-[2.5rem] leading-none" : "text-xl"}`}>{value}</div>
      {sub && <div className="mt-1.5 text-xs leading-relaxed text-muted">{sub}</div>}
    </div>
  );
}

/** What the panel shows while an input is missing or wrong. */
export function Waiting({ text }: { text: string }) {
  return <p className="py-6 text-sm text-muted">{text}</p>;
}
