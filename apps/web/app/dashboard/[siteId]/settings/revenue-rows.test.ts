import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./webhook-actions", () => ({ createWebhookEndpoint: vi.fn(), saveWebhookSecret: vi.fn(), disconnectWebhook: vi.fn() }));
vi.mock("./revenue-actions", () => ({ rotateRevenueKey: vi.fn(), revokeRevenueKey: vi.fn() }));

const { ProviderRow } = await import("./provider-webhook-form");
const { RevenueKeyRow } = await import("./revenue-key-form");
const { PROVIDER_GUIDES } = await import("./payment-providers");

const guide = PROVIDER_GUIDES.stripe;
const base = { siteId: "s1", provider: "stripe" as const, name: guide.name, blurb: guide.blurb, events: guide.events, secretFrom: guide.secretFrom, canEdit: true, available: true };
const url = "https://collect.logbeam.io/v1/webhooks/stripe/lb_wh_1";
const row = (props: Partial<Parameters<typeof ProviderRow>[0]>) => renderToStaticMarkup(createElement(ProviderRow, { ...base, endpoint: null, ...props }));

describe("ProviderRow", () => {
  it("not connected: the logo row says what it reads and offers Connect", () => {
    const html = row({});
    expect(html).toContain('id="payments-stripe"');
    expect(html).toContain(guide.blurb);
    expect(html).toContain(">Connect<");
    expect(html).not.toContain(url);
  });

  it("Connect is off until the site can take payments", () => {
    expect(row({ available: false })).toMatch(/disabled=""[^>]*>Connect</);
  });

  it("waiting for the secret: an amber pill and the two setup steps, open", () => {
    const html = row({ endpoint: { url, hasSecret: false } });
    expect(html).toContain('data-tone="waiting"');
    expect(html).toContain("Finish setup");
    expect(html).toContain(url);
    for (const e of guide.events) expect(html).toContain(e);
    expect(html).toContain("Save secret");
  });

  it("connected: a green pill, the steps folded away, and disconnect behind the menu", () => {
    const html = row({ endpoint: { url, hasSecret: true } });
    expect(html).toContain('data-tone="good"');
    expect(html).toContain("Payments and refunds arrive by themselves");
    expect(html).not.toContain(url);
    expect(html).toContain("Disconnect");
    expect(html).toContain('aria-label="More Stripe actions"');
  });

  it("viewers see the status but no controls", () => {
    const off = row({ canEdit: false });
    expect(off).toContain("Not connected");
    expect(off).not.toContain(">Connect<");
    const on = row({ canEdit: false, endpoint: { url, hasSecret: true } });
    expect(on).toContain("Connected");
    expect(on).not.toContain("Disconnect");
    expect(on).not.toContain(url);
  });
});

describe("RevenueKeyRow", () => {
  it("offers Create key when there is none", () => {
    const html = renderToStaticMarkup(createElement(RevenueKeyRow, { siteId: "s1", existing: null, canEdit: true }));
    expect(html).toContain("Create key");
    expect(html).not.toContain("Remove key");
  });

  it("shows the key's start and date, never the whole key, with replace and remove in the menu", () => {
    const html = renderToStaticMarkup(createElement(RevenueKeyRow, { siteId: "s1", existing: { prefix: "lb_rev_9fK2", made: "Dec 9" }, canEdit: true }));
    expect(html).toContain("lb_rev_9fK2…");
    expect(html).toContain("made Dec 9");
    expect(html).toContain("Replace key");
    expect(html).toContain("Remove key");
    expect(html).not.toContain("Create key");
  });
});
