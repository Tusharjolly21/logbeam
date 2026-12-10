import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ saveProfile: vi.fn(), changePassword: vi.fn(), deleteAccount: vi.fn() }));

const { DeleteAccountRow, DisplayNameRow, PasswordRow } = await import("./account-forms");

const render = <P extends object>(c: (p: P) => React.ReactNode, p: P) => renderToStaticMarkup(createElement(c as never, p as never));

describe("Account rows", () => {
  it("display name: the field is the row's control, with no Save until it changes", () => {
    const html = render(DisplayNameRow, { name: "Tushar" });
    expect(html).toContain("Display name");
    expect(html).toContain('value="Tushar"');
    expect(html).not.toContain(">Save<");
  });

  it("password: folded behind Change password, the form not rendered until opened", () => {
    const html = render(PasswordRow, { email: "a@b.co" });
    expect(html).toContain("Change password");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('name="current"');
  });

  it("delete account: a red Delete… button, nothing else until asked for", () => {
    const html = render(DeleteAccountRow, { deletes: [{ id: "w1", name: "Mine", sites: 2 }], leaves: [], blockers: [] });
    expect(html).toContain("Delete account");
    expect(html).toContain("btn-danger");
    expect(html).toContain("Delete…");
    expect(html).not.toContain("Your password");
  });
});
