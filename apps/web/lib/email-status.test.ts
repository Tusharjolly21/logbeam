import { describe, expect, it } from "vitest";
import { emailStatusOf, emailStatusResponse, parseEmailStatus } from "./email-status";

describe("emailStatusOf", () => {
  it("tells only this session whether its address is confirmed", () => {
    expect(emailStatusOf(null)).toBe("signed-out");
    expect(emailStatusOf({ emailVerifiedAt: null })).toBe("waiting");
    expect(emailStatusOf({ emailVerifiedAt: new Date("2026-12-12T12:00:00Z") })).toBe("confirmed");
  });
});

describe("emailStatusResponse", () => {
  it("answers 401 without a session and is never cached", async () => {
    const res = emailStatusResponse(null);
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toEqual({ status: "signed-out" });
  });

  it("answers 200 with the state for a signed-in user, and nothing else about them", async () => {
    const waiting = emailStatusResponse({ emailVerifiedAt: null });
    expect(waiting.status).toBe(200);
    expect(waiting.headers.get("cache-control")).toContain("no-store");
    expect(await waiting.json()).toEqual({ status: "waiting" });
    expect(await emailStatusResponse({ emailVerifiedAt: new Date() }).json()).toEqual({ status: "confirmed" });
  });
});

describe("parseEmailStatus", () => {
  it("reads the route's answer back", async () => {
    expect(await parseEmailStatus(emailStatusResponse({ emailVerifiedAt: new Date() }))).toBe("confirmed");
    expect(await parseEmailStatus(emailStatusResponse(null))).toBe("signed-out");
  });

  it("treats anything unexpected as a failed check", async () => {
    expect(await parseEmailStatus(new Response("<html>Bad gateway</html>", { status: 502 }))).toBeNull();
    expect(await parseEmailStatus(Response.json({ status: "maybe" }))).toBeNull();
    expect(await parseEmailStatus(Response.json(null))).toBeNull();
  });
});
