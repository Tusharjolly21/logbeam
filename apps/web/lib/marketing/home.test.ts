import { describe, expect, it, vi } from "vitest";
import { homeRoute } from "./home";

describe("homeRoute", () => {
  it("shows the landing page without looking anything up when there is no session cookie", async () => {
    const resolve = vi.fn();
    expect(await homeRoute(false, resolve)).toBe("landing");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("sends a signed-in visitor to the dashboard", async () => {
    expect(await homeRoute(true, async () => ({ user: { id: "u1" } }))).toBe("dashboard");
  });

  it("shows the landing page for an expired or unknown session", async () => {
    expect(await homeRoute(true, async () => null)).toBe("landing");
  });

  it("still shows the landing page when the account database is down", async () => {
    expect(await homeRoute(true, () => Promise.reject(new Error("connection refused")))).toBe("landing");
  });
});
