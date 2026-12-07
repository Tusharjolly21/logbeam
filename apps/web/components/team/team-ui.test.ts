import { describe, expect, it } from "vitest";
import { initials, toneFor } from "./avatars";
import { passwordScore } from "./password-meter";

describe("avatars", () => {
  it("takes initials from a name, or the first letter of an email", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("ada.lovelace@acme.dev")).toBe("A");
    expect(initials("grace")).toBe("G");
    expect(initials("")).toBe("?");
  });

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
