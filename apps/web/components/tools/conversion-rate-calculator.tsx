"use client";

import { useMemo, useState } from "react";
import { rateErrorText } from "@/lib/tools/calc-words";
import { completionsForTarget, conversionRate, formatCount, formatPercent, parseCount, parsePercent } from "@/lib/tools/stats";
import { CalcCard, Figure, NumberField, ResultPanel, Waiting } from "./calc-parts";

/** Where the rate and its range sit on a 0..scale track, as percentages of the track's width. */
function RangeTrack({ rate, low, high }: { rate: number; low: number; high: number }) {
  // Scale to a round number above the range so small rates are not a sliver at the left edge.
  const top = Math.max(0.01, high) * 1.25;
  const pos = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  return (
    <div aria-hidden className="mt-5">
      <div className="relative h-2 rounded-full bg-[var(--bar-track)]">
        <div className="absolute inset-y-0 rounded-full bg-[var(--accent-wash)] ring-1 ring-inset ring-accent/30" style={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }} />
        <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--canvas-raised)] bg-accent shadow-sm" style={{ left: pos(rate) }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[0.7rem] tabular-nums text-muted">
        <span>0%</span>
        <span>{formatPercent(top, 1)}</span>
      </div>
    </div>
  );
}

/** Visitors and completions in, the rate, its 95% Wilson range and the gap to a target out. */
export function ConversionRateCalculator() {
  const [visitors, setVisitors] = useState("4,000");
  const [done, setDone] = useState("120");
  const [target, setTarget] = useState("4");

  const v = parseCount(visitors);
  const c = parseCount(done);
  const t = target.trim() === "" ? null : parsePercent(target);
  const result = useMemo(() => (v === null || c === null ? null : conversionRate(v, c)), [v, c]);

  const visitorsError = visitors.trim() !== "" && (v === null || v === 0) ? rateErrorText("visitors") : null;
  const doneError = done.trim() !== "" && c === null ? rateErrorText("conversions") : result && !result.ok && result.error === "too_many" ? rateErrorText("too_many") : null;
  const targetError = target.trim() !== "" && t === null ? "Enter a rate above 0% and below 100%, or leave it empty." : null;

  return (
    <CalcCard
      label="Conversion rate calculator"
      inputs={
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Visitors" icon="people" value={visitors} onChange={setVisitors} placeholder="4,000" hint="Unique visitors in the period." error={visitorsError} />
            <NumberField label="Completed the action" icon="target" value={done} onChange={setDone} placeholder="120" hint="Sign-ups, purchases or bookings." error={doneError} />
          </div>
          <NumberField label="Target rate (optional)" icon="check" value={target} onChange={setTarget} placeholder="4" suffix="%" decimal hint="See how many more completions it would take." error={targetError} />
        </>
      }
      result={
        <ResultPanel title="Your conversion rate" icon="target">
          {result?.ok ? (
            <>
              <Figure large label="Conversion rate" value={formatPercent(result.value.rate)} sub={`${formatCount(c!)} of ${formatCount(v!)} visitors`} />
              <RangeTrack rate={result.value.rate} low={result.value.low} high={result.value.high} />
              <p className="mt-4 text-sm leading-relaxed text-muted">
                The true rate is very likely between <strong className="font-semibold text-ink">{formatPercent(result.value.low)}</strong> and{" "}
                <strong className="font-semibold text-ink">{formatPercent(result.value.high)}</strong> (95% range).
              </p>
              {t !== null && (
                <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed">
                  {completionsForTarget(v!, c!, t) === 0 ? (
                    <>You are already at or above {formatPercent(t / 100)}.</>
                  ) : (
                    <>
                      To reach {formatPercent(t / 100)} with these visitors, you need{" "}
                      <strong className="font-semibold">{formatCount(completionsForTarget(v!, c!, t))} more</strong> completions.
                    </>
                  )}
                </p>
              )}
            </>
          ) : (
            <Waiting text="Enter your visitors and how many of them completed the action." />
          )}
        </ResultPanel>
      }
    />
  );
}
