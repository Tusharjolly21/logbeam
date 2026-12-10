import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RevenueWaiting } from "./revenue-waiting";

const base = { listening: [], unfinished: [], keySince: null, timeZone: "UTC", prompt: "PROMPT", settingsPath: "/dashboard/s1/settings/revenue" };
const render = (over: Partial<Parameters<typeof RevenueWaiting>[0]>) => renderToStaticMarkup(createElement(RevenueWaiting, { ...base, ...over }));

describe("RevenueWaiting", () => {
  it("says the provider is connected and listening, with the day it was connected", () => {
    const html = render({ listening: [{ provider: "dodo", since: new Date("2026-12-09T10:00:00Z") }] });
    expect(html).toContain("Waiting for your first sale");
    expect(html).toContain("Dodo Payments is connected.");
    expect(html).toContain("Connected Dec 9.");
    expect(html).toContain("Listening");
    expect(html).not.toContain("No revenue yet");
  });

  it("names several providers in one sentence", () => {
    const html = render({ listening: [{ provider: "dodo", since: new Date() }, { provider: "stripe", since: new Date() }] });
    expect(html).toContain("Dodo Payments and Stripe are connected.");
  });

  it("with only a server key, says the key is ready", () => {
    const html = render({ keySince: new Date("2026-12-08T12:00:00Z") });
    expect(html).toContain("Your server key is ready.");
    expect(html).toContain("Made Dec 8.");
  });

  it("links an unfinished provider straight to its settings row", () => {
    const html = render({ keySince: new Date(), unfinished: ["stripe"] });
    expect(html).toContain('href="/dashboard/s1/settings/revenue#payments-stripe"');
    expect(html).toContain("Finish setup");
  });

  it("dates follow the site's time zone", () => {
    const html = render({ listening: [{ provider: "polar", since: new Date("2026-12-09T20:00:00Z") }], timeZone: "Asia/Kolkata" });
    expect(html).toContain("Connected Dec 10.");
  });
});
