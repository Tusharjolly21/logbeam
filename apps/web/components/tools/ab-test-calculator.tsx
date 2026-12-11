"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/landing/icon";
import { Segmented } from "@/components/segmented";
import { abErrorText, abVerdict, type Verdict } from "@/lib/tools/calc-words";
import { abTest, CONFIDENCE_LEVELS, formatPercent, formatPValue, parseCount, type AbError, type AbResult } from "@/lib/tools/stats";
import { CalcCard, FieldGroup, Figure, NumberField, ResultPanel, Waiting } from "./calc-parts";

const TONE: Record<Verdict["tone"], { icon: "check" | "clock"; className: string }> = {
  win: { icon: "check", className: "text-good" },
  loss: { icon: "check", className: "text-ink" },
  unsure: { icon: "clock", className: "text-warning" },
};

/** The colour key for a version: the same fill its bar uses below. A dot, never a letter tile. */
function VersionDot({ strong }: { strong: boolean }) {
  return <span aria-hidden className={`size-2.5 rounded-full ${strong ? "bg-accent" : "bg-[var(--bar-strong)]"}`} />;
}

function RateBars({ r }: { r: AbResult }) {
  const top = Math.max(r.rateA, r.rateB) || 1;
  const rows = [
    { name: "Version A", rate: r.rateA, strong: false },
    { name: "Version B", rate: r.rateB, strong: true },
  ];
  return (
    <div className="mt-5 space-y-2.5">
      {rows.map((row) => (
        <div key={row.name} className="flex items-center gap-3 text-sm">
          <span className="w-[4.5rem] shrink-0 text-muted">{row.name}</span>
          <div className="relative h-2 flex-1 rounded-full bg-[var(--bar-track)]">
            <div className={`absolute inset-y-0 left-0 rounded-full ${row.strong ? "bg-accent" : "bg-[var(--bar-strong)]"}`} style={{ width: `${(row.rate / top) * 100}%` }} />
          </div>
          <span className="w-16 text-right tabular-nums">{formatPercent(row.rate)}</span>
        </div>
      ))}
    </div>
  );
}

const points = (d: number) => `${d >= 0 ? "+" : "−"}${formatPercent(Math.abs(d)).replace("%", "")}`;

/** Visitors and conversions for two versions in; the verdict, uplift, p-value and range out. */
export function AbTestCalculator() {
  const [aVisitors, setAVisitors] = useState("5,000");
  const [aConv, setAConv] = useState("150");
  const [bVisitors, setBVisitors] = useState("5,000");
  const [bConv, setBConv] = useState("200");
  const [level, setLevel] = useState("0.95");

  const parsed = { av: parseCount(aVisitors), ac: parseCount(aConv), bv: parseCount(bVisitors), bc: parseCount(bConv) };
  const filled = Object.values(parsed).every((n) => n !== null);
  const result = useMemo(
    () => (filled ? abTest({ visitors: parsed.av!, conversions: parsed.ac! }, { visitors: parsed.bv!, conversions: parsed.bc! }, Number(level)) : null),
    [filled, parsed.av, parsed.ac, parsed.bv, parsed.bc, level],
  );
  const errs: readonly AbError[] = result && !result.ok ? result.errors : [];
  /** The field's error: unreadable text first, then what the test said about it. */
  const err = (text: string, parsedValue: number | null, unreadable: AbError, ...codes: AbError[]) => {
    if (text.trim() !== "" && parsedValue === null) return abErrorText(unreadable);
    codes = [unreadable, ...codes];
    const hit = codes.find((code) => errs.includes(code));
    return hit ? abErrorText(hit) : null;
  };

  return (
    <CalcCard
      label="A/B test significance calculator"
      inputs={
        <>
          <FieldGroup title="Version A" icon={<VersionDot strong={false} />}>
            <NumberField label="Visitors" icon="people" value={aVisitors} onChange={setAVisitors} error={err(aVisitors, parsed.av, "a_visitors")} />
            <NumberField label="Conversions" icon="target" value={aConv} onChange={setAConv} error={err(aConv, parsed.ac, "a_conversions", "a_too_many")} />
          </FieldGroup>
          <FieldGroup title="Version B" icon={<VersionDot strong />}>
            <NumberField label="Visitors" icon="people" value={bVisitors} onChange={setBVisitors} error={err(bVisitors, parsed.bv, "b_visitors")} />
            <NumberField label="Conversions" icon="target" value={bConv} onChange={setBConv} error={err(bConv, parsed.bc, "b_conversions", "b_too_many")} />
          </FieldGroup>
          <div>
            <span className="text-sm font-medium">Confidence</span>
            <div className="mt-2">
              <Segmented label="Confidence" items={CONFIDENCE_LEVELS.map((c) => ({ key: String(c), label: `${Math.round(c * 100)}%` }))} value={level} onChange={setLevel} />
            </div>
          </div>
        </>
      }
      result={
        <ResultPanel title="Result" icon="branch">
          {result?.ok ? (
            <AbAnswer r={result.value} />
          ) : (
            <Waiting text={errs.includes("no_variation") ? abErrorText("no_variation") : "Enter visitors and conversions for both versions."} />
          )}
        </ResultPanel>
      }
    />
  );
}

function AbAnswer({ r }: { r: AbResult }) {
  const verdict = abVerdict(r);
  const tone = TONE[verdict.tone];
  return (
    <>
      <div className={`flex items-center gap-2 font-display text-xl font-semibold tracking-tight ${tone.className}`}>
        <Icon name={tone.icon} width={18} height={18} aria-hidden />
        {verdict.headline}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{verdict.detail}</p>
      <RateBars r={r} />
      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
        <Figure label="Uplift (B vs A)" value={r.uplift === null ? "–" : `${r.uplift >= 0 ? "+" : "−"}${formatPercent(Math.abs(r.uplift), 1)}`} />
        <Figure label="p-value" value={formatPValue(r.pValue)} />
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        B minus A is likely between {points(r.diffLow)} and {points(r.diffHigh)} percentage points ({Math.round(r.confidence * 100)}% range).
      </p>
      {r.smallSample && (
        <p className="mt-3 flex gap-2 text-xs leading-relaxed text-warning">
          <Icon name="help" width={14} height={14} className="mt-px shrink-0" aria-hidden />
          Fewer than 5 conversions (or non-conversions) in a version. With numbers this small, treat the result as a rough guide.
        </p>
      )}
    </>
  );
}
