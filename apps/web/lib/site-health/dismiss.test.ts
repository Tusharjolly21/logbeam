import { describe, expect, it } from "vitest";
import { MAX_DISMISSED, dismissCookieName, isDismissed, parseDismissed, withDismissed } from "./dismiss";

describe("closed site health notices", () => {
  it("remembers a closed notice and only that one", () => {
    const v = withDismissed(undefined, "refused:origin_not_allowed:http://localhost:3247");
    expect(isDismissed(v, "refused:origin_not_allowed:http://localhost:3247")).toBe(true);
    expect(isDismissed(v, "refused:origin_not_allowed:https://shop.example.com")).toBe(false);
    expect(isDismissed(undefined, "anything")).toBe(false);
  });

  it("keeps several, newest last, without repeats, and forgets the oldest past the limit", () => {
    let v = withDismissed("", "a");
    v = withDismissed(v, "b");
    v = withDismissed(v, "a");
    expect(parseDismissed(v)).toEqual(["b", "a"]);
    for (let i = 0; i < MAX_DISMISSED; i++) v = withDismissed(v, `k${i}`);
    expect(parseDismissed(v)).toHaveLength(MAX_DISMISSED);
    expect(isDismissed(v, "b")).toBe(false);
    expect(isDismissed(v, `k${MAX_DISMISSED - 1}`)).toBe(true);
  });

  it("stores keys safely in a cookie value and survives a mangled one", () => {
    const v = withDismissed(undefined, "refused:origin_not_allowed:https://a.com|b; c=d");
    expect(v).not.toMatch(/[;,\s]/);
    expect(parseDismissed(v)).toEqual(["refused:origin_not_allowed:https://a.com|b; c=d"]);
    expect(parseDismissed("%E0%A4%A|ok")).toEqual(["ok"]);
  });

  it("names one cookie per site, with only cookie-safe characters", () => {
    expect(dismissCookieName("e82aa04c-0066-4cc2-aec3-fe4805c4539d")).toBe("lb_hide_notice_e82aa04c-0066-4cc2-aec3-fe4805c4539d");
    expect(dismissCookieName("a;b=c")).toBe("lb_hide_notice_abc");
  });
});
