import { describe, expect, it } from "vitest";
import { isAiHost } from "./ai-sources";

describe("isAiHost", () => {
  it("matches the host and its subdomains", () => {
    expect(isAiHost("chatgpt.com")).toBe(true);
    expect(isAiHost("www.perplexity.ai")).toBe(true);
    expect(isAiHost("gemini.google.com")).toBe(true);
  });

  it("does not match search engines, look-alikes or nothing", () => {
    expect(isAiHost("www.google.com")).toBe(false);
    expect(isAiHost("notchatgpt.com")).toBe(false);
    expect(isAiHost("chatgpt.com.evil.example")).toBe(false);
    expect(isAiHost("")).toBe(false);
  });
});
