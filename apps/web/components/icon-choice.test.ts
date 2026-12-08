import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IconChoice } from "./icon-choice";

const options = [
  { key: "show", label: "Show", icon: createElement("svg") },
  { key: "hide", label: "Hide", icon: createElement("svg") },
] as const;

describe("IconChoice", () => {
  it("is a labelled radio group with the chosen option checked", () => {
    const html = renderToStaticMarkup(createElement(IconChoice<"show" | "hide">, { label: "Events", options, value: "hide", onChange: () => {} }));
    expect(html).toContain('role="radiogroup" aria-label="Events"');
    expect(html).toMatch(/aria-checked="false" aria-label="Show"/);
    expect(html).toMatch(/aria-checked="true" aria-label="Hide"/);
  });
  it("can be turned off as a whole", () => {
    const html = renderToStaticMarkup(createElement(IconChoice<"show" | "hide">, { label: "Embedding", options, value: "show", onChange: () => {}, disabled: true }));
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });
});
