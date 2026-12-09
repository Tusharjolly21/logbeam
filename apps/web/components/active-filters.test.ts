import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ActiveFilters } from "./active-filters";
import { BackLink } from "./back-link";
import { Drawer } from "./drawer";
import { clearFiltersHref, filterChips, FilterChips } from "./filter-chips";
import type { Filter } from "@/lib/stats/filters";

// Escape support needs the app router, which a static render does not mount.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

/** The opening tags of every link in `html` that carry all of `attrs`. */
const linksWith = (html: string, ...attrs: string[]) => (html.match(/<a [^>]*>/g) ?? []).filter((tag) => attrs.every((a) => tag.includes(a)));

const google: Filter = { dimension: "source", op: "is", value: "google.com" };
const blog: Filter = { dimension: "page", op: "contains", value: "blog" };

describe("ActiveFilters", () => {
  it("renders nothing while nothing is filtered", () => {
    expect(renderToStaticMarkup(createElement(ActiveFilters, { items: [], clearHref: "/x" }))).toBe("");
  });

  it("shows each filter with its own × and a Clear link back to the whole view", () => {
    const html = renderToStaticMarkup(
      createElement(ActiveFilters, {
        items: [{ key: "provider", name: "Provider", value: "OpenAI", removeHref: "/c?purpose=training", removeLabel: "Remove filter: Provider is OpenAI" }],
        clearHref: "/c",
        clearLabel: "Clear filter",
      }),
    );
    expect(html).toContain('role="group" aria-label="Active filters"');
    expect(html).toContain("Provider</span><span class=\"shrink-0 text-muted\">is</span>");
    expect(html).toContain('href="/c?purpose=training"');
    expect(html).toContain('aria-label="Remove filter: Provider is OpenAI"');
    expect(linksWith(html, 'href="/c"', 'class="filter-strip-clear"')).toHaveLength(1);
    expect(html).toContain(">Clear filter<kbd");
  });
});

describe("overview filter chips", () => {
  const params = { range: "7d", f_source: "google.com", fc_page: "blog", details: "page" };

  it("removes one filter per chip and keeps the rest of the view", () => {
    const [source, page] = filterChips([google, blog], "/dashboard/s1", params, { remote: false });
    expect(source!.removeHref).toBe("/dashboard/s1?details=page&fc_page=blog&range=7d");
    expect(page!.removeHref).toBe("/dashboard/s1?details=page&f_source=google.com&range=7d");
    expect(source!.removeLabel).toBe("Remove filter: Source is google.com");
  });

  it("shows a logo for an exact value only, never for typed text", () => {
    const [source, page] = filterChips([google, blog], "/dashboard/s1", params, { remote: false });
    expect(source!.mark).toBeTruthy();
    expect(page!.mark).toBeNull();
  });

  it("clears every filter in one link, keeping the range", () => {
    expect(clearFiltersHref([google, blog], "/dashboard/s1", params)).toBe("/dashboard/s1?details=page&range=7d");
  });

  it("names a single filter's way back 'Clear filter' and several 'Clear all'", () => {
    const one = renderToStaticMarkup(createElement(FilterChips, { filters: [google], basePath: "/d", params: { f_source: "google.com" }, remote: false }));
    const two = renderToStaticMarkup(createElement(FilterChips, { filters: [google, blog], basePath: "/d", params: { f_source: "google.com", fc_page: "blog" }, remote: false }));
    expect(one).toContain(">Clear filter<");
    expect(two).toContain(">Clear all<");
  });
});

describe("Drawer", () => {
  it("closes with a labelled × that follows the close link", () => {
    const html = renderToStaticMarkup(createElement(Drawer, { label: "All sources", header: "Sources", closeHref: "/d?range=7d", children: "rows" }));
    expect(linksWith(html, 'href="/d?range=7d"', 'aria-label="Close"', 'title="Close (Esc)"')).toHaveLength(1);
    expect(html).not.toContain(">Close<");
  });
});

describe("BackLink", () => {
  it("is one link with an arrow and the page it returns to", () => {
    const html = renderToStaticMarkup(createElement(BackLink, { href: "/dashboard/s1/goals", children: "All goals" }));
    expect(linksWith(html, 'href="/dashboard/s1/goals"', 'class="back-link mb-4"')).toHaveLength(1);
    expect(html).toMatch(/^<a [^>]*><svg[\s\S]*<\/svg>All goals<\/a>$/);
  });
});
