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
