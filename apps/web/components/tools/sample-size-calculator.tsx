"use client";

import { useMemo, useState } from "react";
import { Segmented } from "@/components/segmented";
import { runAdvice, sampleErrorText } from "@/lib/tools/calc-words";
import { CONFIDENCE_LEVELS, formatCount, formatPercent, parseCount, parsePercent, POWER_LEVELS, sampleSize } from "@/lib/tools/stats";
import { CalcCard, Figure, NumberField, ResultPanel, Waiting } from "./calc-parts";

const VERSIONS = [2, 3, 4] as const;

function Choice({ label, items, value, onChange }: { label: string; items: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div>
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-2">
        <Segmented label={label} items={items} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Baseline rate, lift, confidence, power and versions in; visitors per version, total and days out. */
export function SampleSizeCalculator() {
  const [baseline, setBaseline] = useState("5");
  const [effect, setEffect] = useState("20");
  const [daily, setDaily] = useState("1,000");
  const [confidence, setConfidence] = useState("0.95");
  const [power, setPower] = useState("0.8");
  const [versions, setVersions] = useState("2");

  const b = parsePercent(baseline);
  const e = effect.trim() === "" ? null : Number(effect.trim().replace(/%$/, ""));
  const d = daily.trim() === "" ? null : parseCount(daily);
  const dailyBad = daily.trim() !== "" && (d === null || d === 0);
  const result = useMemo(
    () =>
      b === null || e === null || !Number.isFinite(e) || dailyBad
        ? null
        : sampleSize({ baselinePercent: b, effectPercent: e, confidence: Number(confidence), power: Number(power), variants: Number(versions), dailyVisitors: d }),
    [b, e, d, dailyBad, confidence, power, versions],
  );

  const baselineError = baseline.trim() !== "" && b === null ? sampleErrorText("baseline") : null;
  const effectError =
    effect.trim() !== "" && (e === null || !Number.isFinite(e) || e <= 0) ? sampleErrorText("effect") : result && !result.ok && result.error === "out_of_range" ? sampleErrorText("out_of_range") : null;

  return (
    <CalcCard
      label="A/B test sample size calculator"
      inputs={
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Current conversion rate" icon="target" value={baseline} onChange={setBaseline} suffix="%" decimal placeholder="5" hint="On the page you will test." error={baselineError} />
            <NumberField label="Smallest lift to find" icon="chart" value={effect} onChange={setEffect} suffix="%" decimal placeholder="20" hint="Relative: 20% takes 5% to 6%." error={effectError} />
          </div>
          <NumberField label="Daily visitors (optional)" icon="calendar" value={daily} onChange={setDaily} placeholder="1,000" hint="Reaching the test each day, all versions together." error={dailyBad ? sampleErrorText("daily") : null} />
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            <Choice label="Confidence" items={CONFIDENCE_LEVELS.map((c) => ({ key: String(c), label: pct(c) }))} value={confidence} onChange={setConfidence} />
            <Choice label="Power" items={POWER_LEVELS.map((p) => ({ key: String(p), label: pct(p) }))} value={power} onChange={setPower} />
            <Choice label="Versions" items={VERSIONS.map((v) => ({ key: String(v), label: String(v) }))} value={versions} onChange={setVersions} />
          </div>
        </>
      }
      result={
        <ResultPanel title="Visitors you need" icon="people">
          {result?.ok ? (
            <>
              <Figure large label="Per version" value={formatCount(result.value.perVariant)} sub={`To spot a move from ${formatPercent(b! / 100)} to ${formatPercent(result.value.targetRate)}.`} />
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
                <Figure label={`Total, ${versions} versions`} value={formatCount(result.value.total)} />
                <Figure label="How long" value={result.value.days === null ? "–" : `${formatCount(result.value.days)} ${result.value.days === 1 ? "day" : "days"}`} sub={result.value.days === null ? "Add daily visitors to see it." : runAdvice(result.value.days)} />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                At {pct(Number(confidence))} confidence and {pct(Number(power))} power: if the lift is real, the test catches it {Math.round(Number(power) * 10)} times in 10.
              </p>
            </>
          ) : (
            <Waiting text="Enter your current rate and the smallest lift worth finding." />
          )}
        </ResultPanel>
      }
    />
  );
}
