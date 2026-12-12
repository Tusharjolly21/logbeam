import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/login/actions", () => ({ logout: vi.fn() }));

const { LogOutRow } = await import("./log-out-row");

describe("LogOutRow", () => {
  const html = renderToStaticMarkup(createElement(LogOutRow, { email: "a@b.co" }));

  it("names who is signed in, so you know which account you leave", () => {
    expect(html).toContain("Signed in as");
    expect(html).toContain("a@b.co");
  });

  it("is a plain form with one Log out submit button (works without JavaScript)", () => {
    expect(html).toMatch(/<form[^>]*>.*<button type="submit" class="btn btn-sm">.*Log out<\/button><\/form>/s);
    expect(html.match(/type="submit"/g)).toHaveLength(1);
  });

  it("is a wide control, so on phones the button runs full width under the hint", () => {
    expect(html).toContain('data-wide=""');
  });
});
