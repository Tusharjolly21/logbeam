import { describe, expect, it } from "vitest";
import { renderEmail } from "./render";

describe("renderEmail", () => {
  const email = renderEmail({
    heading: "Reset your password",
    paragraphs: ["Someone asked to reset the password for <ana@example.com>."],
    action: { label: "Choose a new password", url: "https://app.logbeam.io/reset-password?token=a&b=1" },
    footnote: "The link works once and expires in 1 hour.",
  });

  it("escapes user-controlled text in the HTML body", () => {
    expect(email.html).toContain("&lt;ana@example.com&gt;");
    expect(email.html).not.toContain("<ana@example.com>");
  });

  it("puts the action link in both bodies, escaped in HTML", () => {
    expect(email.html).toContain('href="https://app.logbeam.io/reset-password?token=a&amp;b=1"');
    expect(email.text).toContain("https://app.logbeam.io/reset-password?token=a&b=1");
  });

  it("writes a readable text body with every paragraph and the footnote", () => {
    expect(email.text).toContain("Reset your password");
    expect(email.text).toContain("Someone asked to reset the password for <ana@example.com>.");
    expect(email.text).toContain("The link works once and expires in 1 hour.");
  });

  it("only links http(s) URLs", () => {
    expect(() => renderEmail({ heading: "x", paragraphs: [], action: { label: "x", url: "javascript:alert(1)" } })).toThrow();
  });
});

describe("renderEmail with numbers and lists (reports)", () => {
  const email = renderEmail({
    eyebrow: "Weekly report · Nov 30 – Dec 6, 2026",
    heading: "Acme <shop>",
    paragraphs: [],
    stats: [
      { label: "Visitors", value: "1,204", change: { text: "12%", direction: "up", tone: "good" } },
      { label: "Bounce rate", value: "41%", change: { text: "3%", direction: "up", tone: "bad" } },
      { label: "Visit duration", value: "–" },
    ],
    lists: [
      { title: "Top pages", valueLabel: "Visitors", rows: [{ label: "/pricing?a=<b>", value: "300", share: 1 }, { label: "/", value: "30", share: 0.1 }], empty: "No page views" },
      { title: "Top sources", valueLabel: "Visitors", rows: [], empty: "No visits from other sites" },
    ],
    action: { label: "Open the dashboard", url: "https://logbeam.io/dashboard/s1" },
    links: [{ label: "Unsubscribe", url: "https://logbeam.io/unsubscribe?token=t&x=1" }],
  });

  it("shows every number, with its change in words in the text body", () => {
    expect(email.html).toContain("1,204");
    expect(email.text).toContain("Visitors: 1,204 (up 12%)");
    expect(email.text).toContain("Bounce rate: 41% (up 3%)");
    expect(email.text).toContain("Visit duration: –");
  });

  it("colours a change by its tone, not its direction", () => {
    expect(email.html).toMatch(/color:#1f8a3b">&#9650; 12%/);
    expect(email.html).toMatch(/color:#d92d20">&#9650; 3%/);
  });

  it("escapes list labels and shows the empty text for a list with no rows", () => {
    expect(email.html).toContain("/pricing?a=&lt;b&gt;");
    expect(email.html).toContain("No visits from other sites");
    expect(email.text).toContain("Top sources (visitors)\n  No visits from other sites");
  });

  it("draws bars in proportion, never thinner than a sliver", () => {
    expect(email.html).toContain("rgba(0,113,227,0.10) 100%");
    expect(email.html).toContain("rgba(0,113,227,0.10) 10%");
  });

  it("puts the small links under the card in both bodies", () => {
    expect(email.html).toContain('href="https://logbeam.io/unsubscribe?token=t&amp;x=1"');
    expect(email.text).toContain("Unsubscribe: https://logbeam.io/unsubscribe?token=t&x=1");
  });

  it("refuses a non-http small link", () => {
    expect(() => renderEmail({ heading: "x", paragraphs: [], links: [{ label: "x", url: "javascript:1" }] })).toThrow();
  });
});

describe("renderEmail with the LogBeam mark", () => {
  const logo = { url: "https://app.logbeam.io/brand/email-mark.png", width: 32, height: 17 };

  it("shows the mark before the name, sized, with empty alt text so blocked images leave just the name", () => {
    const { html } = renderEmail({ heading: "x", paragraphs: [], logo });
    expect(html).toContain('<img src="https://app.logbeam.io/brand/email-mark.png" width="32" height="17" alt=""');
    expect(html.indexOf("email-mark.png")).toBeLessThan(html.indexOf(">LogBeam<"));
  });

  it("shows just the name without a mark", () => {
    const { html } = renderEmail({ heading: "x", paragraphs: [] });
    expect(html).not.toContain("<img");
    expect(html).toContain(">LogBeam</p>");
  });

  it("only loads http(s) images, escaped", () => {
    expect(() => renderEmail({ heading: "x", paragraphs: [], logo: { ...logo, url: "javascript:alert(1)" } })).toThrow();
    expect(renderEmail({ heading: "x", paragraphs: [], logo: { ...logo, url: 'https://a.test/m.png?"><x' } }).html).toContain("m.png?&quot;&gt;&lt;x");
  });

  it("keeps the mark out of the text body", () => {
    expect(renderEmail({ heading: "x", paragraphs: [], logo }).text).not.toContain("email-mark");
  });
});
