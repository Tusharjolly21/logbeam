import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineChart } from "./line-chart";

const series = Array.from({ length: 12 }, (_, i) => ({ visitors: i + 1, pageviews: 2 * (i + 1) }));
const label = (i: number) => `L${i}`;

describe("LineChart", () => {
  it("labels the whole period's axis when it runs past the last point, so Today shows all 24 hours", () => {
    const html = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, slots: 24 }));
    // Labels are thinned to fit, but the last positions (hours still ahead) are on the axis too.
    expect(html).toContain(">L0<");
    expect(html).toMatch(/>L2[0-2]</);
  });

  it("keeps the anchored label when thinning, like the midnight of the last 24 hours", () => {
    const html = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, slots: 24, labelAnchor: 11 }));
    expect(html).toContain(">L11<");
  });

  it("dashes the segment of a still-counting last point, and only then", () => {
    const live = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, inProgress: true }));
    const done = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label }));
    expect(live).toContain('data-testid="in-progress"');
    expect(done).not.toContain('data-testid="in-progress"');
  });

  it("dashes the first segment when the first point holds only part of a week or month", () => {
    const part = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, partialFirst: true, inProgress: true }));
    const whole = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, inProgress: true }));
    expect(part).toContain('data-testid="part-bucket"');
    expect(part).toContain('data-testid="in-progress"');
    expect(whole).not.toContain('data-testid="part-bucket"');
    const two = renderToStaticMarkup(createElement(LineChart, { series: series.slice(0, 2), metric: "visitors", label, title: label, partialFirst: true, inProgress: true }));
    // Two points, both partial: one dashed segment, not two drawn over each other.
    expect(two).toContain('data-testid="in-progress"');
    expect(two).not.toContain('data-testid="part-bucket"');
  });

  it("shades and labels the points before counting began, and only when there are some", () => {
    const early = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label, notCounted: 5 }));
    const none = renderToStaticMarkup(createElement(LineChart, { series, metric: "visitors", label, title: label }));
    expect(early).toContain('data-testid="not-counted"');
    expect(early).toContain("Not counted yet");
    expect(none).not.toContain('data-testid="not-counted"');
  });
});
