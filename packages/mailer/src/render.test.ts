import { describe, expect, it } from "vitest";
import { LOGO_CLASSES, renderEmail } from "./render";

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
    expect(html).toContain('src="https://app.logbeam.io/brand/email-mark.png" width="32" height="17" alt=""');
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

  it("adds no dark mode rules or second image without a white mark", () => {
    const { html } = renderEmail({ heading: "x", paragraphs: [], logo });
    expect(html).not.toContain("<style>");
    expect(html.match(/<img/g)).toHaveLength(1);
  });
});

describe("renderEmail with a white mark for dark mode", () => {
  const dark = { url: "https://app.logbeam.io/brand/email-mark-dark.png", width: 37, height: 18 };
  const logo = { url: "https://app.logbeam.io/brand/email-mark.png", width: 35, height: 16, dark };
  const { html, text } = renderEmail({ heading: "x", paragraphs: [], logo });
  const blocks = [...html.matchAll(/<style>(.*?)<\/style>/g)].map((m) => m[1]!);
  const style = blocks.join("");

  it("shows the ink mark by default and hides the white one", () => {
    expect(html).toContain(`<img class="${LOGO_CLASSES.ink}" src="https://app.logbeam.io/brand/email-mark.png" width="35" height="16" alt="" style="display:block;`);
    expect(html).toContain(`<img class="${LOGO_CLASSES.dark}" src="https://app.logbeam.io/brand/email-mark-dark.png" width="37" height="18" alt="" style="display:none;`);
    expect(html.indexOf(LOGO_CLASSES.dark + '" src')).toBeLessThan(html.indexOf(">LogBeam<"));
  });

  it("keeps the white mark away from Outlook for Windows, which can show hidden images", () => {
    expect(html).toMatch(new RegExp(`<!--\\[if !mso\\]><!--><img class="${LOGO_CLASSES.dark}"[^>]*><!--<!\\[endif\\]-->`));
  });

  it("gives Gmail what its u + .body hook needs: a doctype and a body with the class body", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<body class="body"');
  });

  it("swaps to the white mark in Gmail, blended so it is dark on a light page and light on a dark one", () => {
    expect(style).toContain(`u + .body .${LOGO_CLASSES.ink}{display:none !important}`);
    expect(style).toContain(`u + .body .${LOGO_CLASSES.dark}{display:block !important;mix-blend-mode:difference}`);
  });

  it("keeps Gmail's rules apart from attribute selectors, which make Gmail drop a whole <style>", () => {
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain("u + .body");
    expect(blocks[0]).not.toContain("[");
    expect(blocks[1]).toContain("[data-ogsc]");
  });

  it("swaps to the white mark, unblended, where Outlook has recoloured the email for dark mode", () => {
    expect(style).toContain(`[data-ogsc] .${LOGO_CLASSES.ink},[data-ogsb] .${LOGO_CLASSES.ink}{display:none !important}`);
    expect(style).toContain(`[data-ogsc] .${LOGO_CLASSES.dark},[data-ogsb] .${LOGO_CLASSES.dark}{display:block !important}`);
    // Outlook marks the elements it recolours, so an ancestor of the mark needs a colour and a background.
    expect(html).toMatch(/<body class="body"[^>]*><div style="background:#f5f5f7;color:#1d1d1f">/);
  });

  it("never asks for a dark mode media query, so apps that honour color-scheme keep the light email", () => {
    expect(html).not.toContain("prefers-color-scheme");
    expect(html).toContain('<meta name="color-scheme" content="light">');
  });

  it("only loads an http(s) white mark, escaped", () => {
    expect(() => renderEmail({ heading: "x", paragraphs: [], logo: { ...logo, dark: { ...dark, url: "data:image/png;base64,AA" } } })).toThrow();
    expect(renderEmail({ heading: "x", paragraphs: [], logo: { ...logo, dark: { ...dark, url: 'https://a.test/d.png?"><x' } } }).html).toContain("d.png?&quot;&gt;&lt;x");
  });

  it("keeps both marks out of the text body", () => {
    expect(text).not.toContain("email-mark");
  });
});
