import { parseExclusion } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { exclusionErrorSentence } from "./exclusions-view";

function errorFor(kind: string, value: string): string {
  const r = parseExclusion(kind, value);
  if (r.ok) throw new Error("expected an error");
  return exclusionErrorSentence(r.error);
}

describe("exclusionErrorSentence", () => {
  it("asks for a value when the field is empty", () => {
    expect(errorFor("ip", "  ")).toBe("Type a rule first.");
  });

  it("turns parser messages into sentences", () => {
    expect(errorFor("country", "India")).toBe("A two-letter country code, e.g. IN or US.");
    expect(errorFor("ip", "999.1.1.1")).toMatch(/^Not an IP address or CIDR range .*\.$/);
    expect(errorFor("path", "admin")).toMatch(/^A path starts with \//);
  });
});
