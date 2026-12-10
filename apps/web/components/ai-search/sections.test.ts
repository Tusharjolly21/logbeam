import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PageRow, ProviderRow } from "@/lib/ai-search/report";
import { AiPagesTable, ProviderList } from "./sections";

const provider: ProviderRow = { provider: "OpenAI", assistants: ["chatgpt"], crawled: 0, live: 0, visits: 3, previousVisits: 1 };
const page: PageRow = { path: "/pricing", crawled: 0, live: 0, visits: 3, previousVisits: 1, readers: [], senders: ["chatgpt"], status: "visited" };

describe("AI search sections without crawler reports", () => {
  it("says reads are not tracked instead of drawing zero crawls", () => {
    const off = renderToStaticMarkup(createElement(ProviderList, { rows: [provider], crawls: false }));
    expect(off).toContain("Reads not tracked");
    expect(off).not.toContain("Crawled");
    const on = renderToStaticMarkup(createElement(ProviderList, { rows: [provider] }));
    expect(on).toContain("Crawled");
  });

  it("puts a dash in the crawl columns of the pages table", () => {
    const off = renderToStaticMarkup(createElement(AiPagesTable, { rows: [page], crawls: false }));
    const notTracked = /title="Your server does not report AI crawlers yet[^"]*">–</g;
    expect(off.match(notTracked)).toHaveLength(2);
    const on = renderToStaticMarkup(createElement(AiPagesTable, { rows: [page] }));
    expect(on.match(notTracked)).toBeNull();
  });
});
