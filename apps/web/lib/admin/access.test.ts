import { describe, expect, it } from "vitest";
import { adminEmails, isAdmin } from "./access";

const env = (v?: string) => ({ LOGBEAM_ADMIN_EMAILS: v });
const confirmed = new Date("2026-12-01T00:00:00Z");

describe("admin access", () => {
  it("lets nobody in when the setting is missing or empty", () => {
    expect(adminEmails(env()).size).toBe(0);
    expect(
      isAdmin({ email: "owner@logbeam.io", emailVerifiedAt: confirmed }, env()),
    ).toBe(false);
    expect(
      isAdmin(
        { email: "owner@logbeam.io", emailVerifiedAt: confirmed },
        env("  "),
      ),
    ).toBe(false);
  });

  it("reads a comma or space separated list, ignoring case and junk", () => {
    expect([
      ...adminEmails(
        env(" Owner@LogBeam.io, second@x.com ;not-an-email  third@y.org"),
      ),
    ]).toEqual(["owner@logbeam.io", "second@x.com", "third@y.org"]);
  });

  it("lets in a listed address only once it is confirmed", () => {
    const e = env("owner@logbeam.io");
    expect(
      isAdmin({ email: "OWNER@logbeam.io", emailVerifiedAt: confirmed }, e),
    ).toBe(true);
    expect(
      isAdmin({ email: "owner@logbeam.io", emailVerifiedAt: null }, e),
    ).toBe(false);
    expect(
      isAdmin({ email: "someone@logbeam.io", emailVerifiedAt: confirmed }, e),
    ).toBe(false);
    expect(isAdmin(null, e)).toBe(false);
  });

  it("does not match a longer address that contains a listed one", () => {
    const e = env("owner@logbeam.io");
    expect(
      isAdmin({ email: "xowner@logbeam.io", emailVerifiedAt: confirmed }, e),
    ).toBe(false);
    expect(
      isAdmin(
        { email: "owner@logbeam.io.evil.com", emailVerifiedAt: confirmed },
        e,
      ),
    ).toBe(false);
  });

  it("reads at most ten addresses", () => {
    const many = Array.from({ length: 12 }, (_, i) => `a${i}@x.com`).join(",");
    expect(adminEmails(env(many)).size).toBe(10);
  });
});
