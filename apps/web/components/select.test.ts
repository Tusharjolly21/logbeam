import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Select } from "./select";

const options = [
  { value: "", label: "Choose a goal", disabled: true },
  { value: "g1", label: "Signup" },
  { value: "g2", label: "Purchase" },
];

describe("Select", () => {
  it("is a closed combobox showing the chosen label", () => {
    const html = renderToStaticMarkup(createElement(Select, { options, defaultValue: "g2", "aria-label": "Goal" }));
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain(">Purchase<");
    expect(html).not.toContain('role="listbox"');
  });

  it("posts its value under its name, and keeps required for form validation", () => {
    const html = renderToStaticMarkup(createElement(Select, { options, name: "step", required: true, defaultValue: "g1" }));
    expect(html).toMatch(/<input[^>]*name="step"[^>]*value="g1"/);
    expect(html).toMatch(/<input[^>]*required/);
  });

  it("shows the placeholder, muted, while nothing is chosen", () => {
    const html = renderToStaticMarkup(createElement(Select, { options, placeholder: "Choose a goal" }));
    expect(html).toMatch(/text-muted">Choose a goal</);
  });

  it("follows a controlled value", () => {
    const html = renderToStaticMarkup(createElement(Select, { options, value: "g1", onChange: () => {} }));
    expect(html).toContain(">Signup<");
  });
});
