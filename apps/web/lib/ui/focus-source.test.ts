import { describe, expect, it } from "vitest";
import { isNavigationKey, nextFocusSource, trackFocusSource } from "./focus-source";

const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mods });

function keydown(k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) {
  return Object.assign(new Event("keydown"), key(k, mods));
}

describe("isNavigationKey", () => {
  it("counts keys that move or use focus", () => {
    for (const k of ["Tab", "ArrowDown", "ArrowUp", "Home", "End", "Enter", " ", "Escape"]) expect(isNavigationKey(key(k))).toBe(true);
  });
  it("ignores modifiers pressed on their own (a screenshot shortcut starts with these)", () => {
    for (const k of ["Shift", "Meta", "Control", "Alt", "CapsLock"]) expect(isNavigationKey(key(k))).toBe(false);
  });
  it("ignores shortcuts and typing", () => {
    expect(isNavigationKey(key("k", { metaKey: true }))).toBe(false);
    expect(isNavigationKey(key("Tab", { altKey: true }))).toBe(false);
    expect(isNavigationKey(key("r", { ctrlKey: true }))).toBe(false);
    expect(isNavigationKey(key("a"))).toBe(false);
  });
});

describe("nextFocusSource", () => {
  it("reads a press as the pointer and a navigation key as the keyboard", () => {
    expect(nextFocusSource({ type: "pointerdown" })).toBe("pointer");
    expect(nextFocusSource({ type: "keydown", ...key("Tab") })).toBe("keyboard");
  });
  it("changes nothing for other keys and events", () => {
    expect(nextFocusSource({ type: "keydown", ...key("Shift") })).toBeNull();
    expect(nextFocusSource({ type: "focus" })).toBeNull();
  });
});

describe("trackFocusSource", () => {
  it("follows the last real source and stops when told", () => {
    const doc = new EventTarget();
    const root = { dataset: {} as DOMStringMap };
    const stop = trackFocusSource(doc, root);

    expect(root.dataset.focusSource).toBeUndefined();
    doc.dispatchEvent(new Event("pointerdown"));
    expect(root.dataset.focusSource).toBe("pointer");
    // A click, then Shift (or Cmd+Shift+4): still the pointer, so no ring appears on the clicked row.
    doc.dispatchEvent(keydown("Shift"));
    doc.dispatchEvent(keydown("4", { metaKey: true }));
    expect(root.dataset.focusSource).toBe("pointer");
    doc.dispatchEvent(keydown("Tab"));
    expect(root.dataset.focusSource).toBe("keyboard");

    stop();
    doc.dispatchEvent(new Event("pointerdown"));
    expect(root.dataset.focusSource).toBe("keyboard");
  });
});
