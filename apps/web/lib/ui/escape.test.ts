import { describe, expect, it, vi } from "vitest";
import { createEscapeStack, listenForEscape, targetOwnsEscape } from "./escape";

function press(target: EventTarget, init: Partial<KeyboardEvent> & { from?: unknown } = {}) {
  const { from = null, ...rest } = init;
  const e = Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape", isComposing: false, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...rest });
  Object.defineProperty(e, "target", { value: from });
  target.dispatchEvent(e);
  return e;
}

describe("createEscapeStack", () => {
  it("runs only the top layer: a drawer closes before filters clear, filters before leaving a detail page", () => {
    const stack = createEscapeStack();
    const calls: string[] = [];
    const page = stack.register("page", () => calls.push("page"));
    const drawer = stack.register("drawer", () => calls.push("drawer"));
    const view = stack.register("view", () => calls.push("view"));

    expect(stack.top()).toBe("drawer");
    stack.handle();
    drawer();
    stack.handle();
    view();
    stack.handle();
    page();
    expect(stack.handle()).toBe(false);
    expect(calls).toEqual(["drawer", "view", "page"]);
  });

  it("picks the newest handler of the same layer", () => {
    const stack = createEscapeStack();
    const calls: string[] = [];
    stack.register("view", () => calls.push("older"));
    stack.register("view", () => calls.push("newer"));
    stack.handle();
    expect(calls).toEqual(["newer"]);
  });
});

describe("targetOwnsEscape", () => {
  it("leaves Escape to text fields and to elements that use it themselves", () => {
    expect(targetOwnsEscape({ tagName: "input" })).toBe(true);
    expect(targetOwnsEscape({ tagName: "TEXTAREA" })).toBe(true);
    expect(targetOwnsEscape({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(targetOwnsEscape({ tagName: "DIV", closest: (s: string) => (s === "[data-own-escape]" ? {} : null) })).toBe(true);
  });
  it("takes it everywhere else", () => {
    expect(targetOwnsEscape(null)).toBe(false);
    expect(targetOwnsEscape({ tagName: "A", closest: () => null })).toBe(false);
  });
});

describe("listenForEscape", () => {
  it("steps back on a plain Escape and marks the press handled", () => {
    const doc = new EventTarget();
    const stack = createEscapeStack();
    const run = vi.fn();
    stack.register("view", run);
    const stop = listenForEscape(stack, doc, () => false);

    expect(press(doc).defaultPrevented).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);

    stop();
    press(doc);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("ignores other keys, chords, typing in a field, and presses an open menu or dialog will take", () => {
    const doc = new EventTarget();
    const stack = createEscapeStack();
    const run = vi.fn();
    stack.register("view", run);
    let menuOpen = false;
    listenForEscape(stack, doc, () => menuOpen);

    press(doc, { key: "Enter" });
    press(doc, { shiftKey: true });
    press(doc, { metaKey: true });
    press(doc, { isComposing: true });
    press(doc, { from: { tagName: "INPUT" } });
    menuOpen = true;
    expect(press(doc).defaultPrevented).toBe(false);
    expect(run).not.toHaveBeenCalled();

    menuOpen = false;
    press(doc);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
