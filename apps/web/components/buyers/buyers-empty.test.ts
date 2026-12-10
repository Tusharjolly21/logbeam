import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BuyersEmpty } from "./buyers-empty";

const since = new Date("2026-12-09T08:00:00Z");
const render = (state: Parameters<typeof BuyersEmpty>[0]["state"]) => renderToStaticMarkup(createElement(BuyersEmpty, { state, revenueHref: "/dashboard/s1/revenue" }));

describe("BuyersEmpty", () => {
  it("says which provider is connected and suggests a longer range, without asking to set revenue up", () => {
    const html = render({ kind: "waiting", listening: [{ provider: "dodo", since }], unfinished: [], keySince: null });
    expect(html).toContain("Dodo Payments is connected.");
    expect(html).toContain("Try a longer date range.");
    expect(html).toContain("Open Revenue");
    expect(html).not.toContain("Set up revenue");
  });

  it("names a server key when that is what is connected", () => {
    expect(render({ kind: "waiting", listening: [], unfinished: ["stripe"], keySince: since })).toContain("Your server key for payments is ready.");
  });

  it("asks to set revenue up only when nothing is connected", () => {
    const html = render({ kind: "setup" });
    expect(html).toContain("Set up revenue");
    expect(html).toContain("Connect your payments");
  });
});
