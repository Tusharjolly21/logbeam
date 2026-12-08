import { describe, expect, it } from "vitest";
import { toneFor } from "./avatars";
import { passwordScore } from "./password-meter";

describe("avatars", () => {
  it("gives the same text the same tone, whatever its case", () => {
    expect(toneFor("Ada@acme.dev")).toBe(toneFor("ada@acme.dev"));
  });
});

describe("passwordScore", () => {
  it("rates length first, then variety", () => {
    expect(passwordScore("")).toBe(0);
    expect(passwordScore("short")).toBe(1);
    expect(passwordScore("abcdefghij")).toBe(2);
    expect(passwordScore("abcdefghijklmn")).toBe(3);
    expect(passwordScore("Abcdefgh12!x")).toBe(4);
  });
});
