import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MARK } from "@/lib/brand/brand";
import { LogoMark, MARK_EM } from "./logo";

describe("LogoMark", () => {
  it("draws the brand mark in the text colour, hidden from screen readers by default", () => {
    const html = renderToStaticMarkup(createElement(LogoMark));
    expect(html).toContain(`d="${MARK.path}"`);
    expect(html).toContain('fill="currentColor"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("is a named image when given a title", () => {
    const html = renderToStaticMarkup(createElement(LogoMark, { title: "LogBeam" }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="LogBeam"');
  });
});

describe("MARK_EM (the mark next to live text)", () => {
  it("matches the lockup: caps 42 of the mark's 48, gap 20, the sun's foot on the baseline", () => {
    const cap = 0.7275; // Inter's cap height in em
    expect(MARK_EM.height).toBeCloseTo((cap * 48) / 42, 4);
    expect(MARK_EM.gap).toBeCloseTo((cap * 20) / 42, 4);
    expect(MARK_EM.baselineShift).toBeCloseTo(0, 4);
  });
});
