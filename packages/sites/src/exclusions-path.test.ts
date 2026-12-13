import { describe, expect, it } from "vitest";
import { compileExclusions, MAX_MATCHED_PATH } from "./exclusions";

const matcher = (pattern: string) => {
  const m = compileExclusions([{ kind: "path", value: pattern }]);
  return (path: string) => m.excludesPage({ path, host: "" });
};

/** The regular expression the matcher used to build: the reference for what each pattern means. */
function reference(pattern: string): RegExp {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === "*" && pattern[i + 1] === "*") {
      if (re.endsWith("\\/")) re = `${re.slice(0, -2)}(?:\\/.*)?`;
      else re += ".*";
      i++;
    } else if (ch === "*") re += "[^/]*";
    else re += ch.replace(/[.+?^${}()|[\]\\/]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

describe("path rules", () => {
  it("mean exactly what the old regular expressions meant", () => {
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const pick = (parts: string[], len: number) => Array.from({ length: len }, () => parts[rand(parts.length)]).join("");
    for (let i = 0; i < 3000; i++) {
      const pattern = "/" + pick(["a", "b", "/", "*", "**", "."], 1 + rand(7)).replace(/\*{3,}/g, "**");
      const path = "/" + pick(["a", "b", "/", "."], rand(9));
      expect(matcher(pattern)(path), `${pattern} vs ${path}`).toBe(reference(pattern).test(path));
    }
  });

  it("stays fast on patterns that made the regular expression backtrack", () => {
    const evil = "/" + "*a".repeat(40) + "b";
    const path = "/" + "a".repeat(5000);
    const started = performance.now();
    expect(matcher(evil)(path)).toBe(false);
    expect(matcher("/**a**a**a**a**a**b")(path)).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("matches a very long path on the part the collector stores", () => {
    const long = "/x/" + "y".repeat(MAX_MATCHED_PATH * 2);
    expect(matcher("/x/**")(long)).toBe(true);
    expect(matcher("/x/*z")(long + "z")).toBe(false);
  });
});
