import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./crawler-actions", () => ({ rotateCrawlerKey: vi.fn(), revokeCrawlerKey: vi.fn() }));
vi.mock("./import/actions", () => ({ startImport: vi.fn(), undoImport: vi.fn() }));

const { CrawlerKeyRow } = await import("./crawler-key-form");
const { ImportForm } = await import("./import/import-form");
const { SOURCE_GUIDES } = await import("./import/guides");
const { LogoStack } = await import("@/components/settings/logo-stack");

describe("CrawlerKeyRow", () => {
  it("no key yet: says what the key is for and offers to make one", () => {
    const html = renderToStaticMarkup(createElement(CrawlerKeyRow, { siteId: "s1", existing: null, canEdit: true }));
    expect(html).toContain("Your server uses it to report crawler visits");
    expect(html).toContain("Create key");
  });

  it("a key: its start and date, with Replace and Remove in the menu", () => {
    const html = renderToStaticMarkup(createElement(CrawlerKeyRow, { siteId: "s1", existing: { prefix: "lb_crawl_9fK2", made: "Dec 9" }, canEdit: true }));
    expect(html).toContain("lb_crawl_9fK2…");
    expect(html).toContain("made Dec 9");
    expect(html).toContain("Replace");
    expect(html).toContain("Remove");
  });
});

describe("ImportForm", () => {
  const html = renderToStaticMarkup(createElement(ImportForm, { siteId: "s1" }));

  it("one row per source with its logo, what it brings over and an Import button", () => {
    for (const [source, guide] of Object.entries(SOURCE_GUIDES)) {
      expect(html).toContain(`id="import-${source}"`);
      expect(html).toContain(guide.name);
      expect(html).toContain(guide.blurb);
    }
    expect(html.match(/>Import</g)).toHaveLength(Object.keys(SOURCE_GUIDES).length);
  });

  it("starts folded: no file picker until a source is opened", () => {
    expect(html).not.toContain('type="file"');
    expect(html).toContain('aria-expanded="false"');
  });
});

describe("LogoStack", () => {
  it("names every logo for screen readers and on hover", () => {
    const html = renderToStaticMarkup(createElement(LogoStack, { label: "Imports from", marks: [{ name: "Umami", mark: "umami" }, { name: "PostHog", mark: "posthog" }] }));
    expect(html).toContain('aria-label="Imports from: Umami, PostHog"');
    expect(html).toContain('title="PostHog"');
  });
});
