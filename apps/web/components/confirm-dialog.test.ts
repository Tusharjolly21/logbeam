import { describe, expect, it } from "vitest";
import { matches } from "./confirm-dialog";

describe("matches", () => {
  it("needs the exact text, ignoring spaces around it", () => {
    expect(matches("nexus-ui.com", "nexus-ui.com")).toBe(true);
    expect(matches("  nexus-ui.com ", "nexus-ui.com")).toBe(true);
    expect(matches("nexus-ui.co", "nexus-ui.com")).toBe(false);
    expect(matches("Nexus-UI.com", "nexus-ui.com")).toBe(false);
  });
  it("never matches empty text", () => {
    expect(matches("", "")).toBe(false);
    expect(matches("  ", " ")).toBe(false);
  });
});

describe("ConfirmDelete", () => {
  it("renders the trigger as written, so the page's first render is the same on the server and in the browser", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { ConfirmDelete } = await import("./confirm-dialog");
    const trigger = createElement("button", { className: "btn" }, "Delete goal");
    const html = renderToStaticMarkup(createElement(ConfirmDelete, { trigger, action: () => {}, title: "Delete?", description: "Gone." }));
    expect(html).toBe('<span class="contents"><button class="btn">Delete goal</button></span>');
  });
});
