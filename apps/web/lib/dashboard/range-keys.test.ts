import { describe, expect, it } from "vitest";
import { PRESETS } from "../range";
import { COMPARE_KEY, presetForKey, RANGE_KEYS, shortcutLetter, type KeyPress } from "./range-keys";

const press = (key: string, over: Partial<KeyPress> = {}): KeyPress => ({ key, metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, isComposing: false, ...over });

describe("range keys", () => {
  it("gives each key to one preset that exists", () => {
    const keys = Object.values(RANGE_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
    for (const preset of Object.keys(RANGE_KEYS)) expect(PRESETS.some((p) => p.value === preset)).toBe(true);
  });

  it("maps a letter in either case to its preset", () => {
    expect(presetForKey(press("w"), null)).toBe("7d");
    expect(presetForKey(press("T"), null)).toBe("30d");
    expect(presetForKey(press("d"), { tagName: "BODY" })).toBe("today");
    expect(presetForKey(press("z"), null)).toBeNull();
  });

  it("leaves typing, browser shortcuts and handled presses alone", () => {
    expect(presetForKey(press("w"), { tagName: "INPUT" })).toBeNull();
    expect(presetForKey(press("w"), { tagName: "textarea" })).toBeNull();
    expect(presetForKey(press("w"), { tagName: "DIV", isContentEditable: true })).toBeNull();
    expect(presetForKey(press("w", { ctrlKey: true }), null)).toBeNull();
    expect(presetForKey(press("w", { metaKey: true }), null)).toBeNull();
    expect(presetForKey(press("w", { altKey: true }), null)).toBeNull();
    expect(presetForKey(press("w", { defaultPrevented: true }), null)).toBeNull();
    expect(presetForKey(press("w", { isComposing: true }), null)).toBeNull();
  });

  it("keeps the compare key apart from the range keys", () => {
    expect(Object.values(RANGE_KEYS)).not.toContain(COMPARE_KEY);
    expect(shortcutLetter(press("X"), null)).toBe("x");
    expect(shortcutLetter(press("Enter"), null)).toBeNull();
    expect(shortcutLetter(press("x", { metaKey: true }), null)).toBeNull();
  });
});
