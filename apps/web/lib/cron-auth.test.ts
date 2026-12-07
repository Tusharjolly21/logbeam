import { describe, expect, it } from "vitest";
import { cronAuthorized } from "./cron-auth";

describe("cronAuthorized", () => {
  it("accepts the bearer secret", () => {
    expect(cronAuthorized("Bearer s3cret-value-long-enough", "s3cret-value-long-enough")).toBe(true);
  });
  it("rejects a wrong or missing header", () => {
    expect(cronAuthorized("Bearer nope", "s3cret-value-long-enough")).toBe(false);
    expect(cronAuthorized(null, "s3cret-value-long-enough")).toBe(false);
    expect(cronAuthorized("s3cret-value-long-enough", "s3cret-value-long-enough")).toBe(false);
  });
  it("is closed when no secret is configured", () => {
    expect(cronAuthorized("Bearer ", undefined)).toBe(false);
    expect(cronAuthorized("Bearer ", "")).toBe(false);
  });
});
