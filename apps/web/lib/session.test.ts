import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { AttemptLimiter, createSessionToken, readSessionToken, SESSION_TTL_MS } from "./session";

const SECRET = "x".repeat(40);

describe("password", () => {
  it("verifies the right password only", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("scrypt:")).toBe(true);
    expect(h).not.toContain("$");
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("session token", () => {
  it("round-trips and expires", () => {
    const t = createSessionToken("me@example.com", SECRET, 1000);
    expect(readSessionToken(t, SECRET, 2000)).toBe("me@example.com");
    expect(readSessionToken(t, SECRET, 1000 + SESSION_TTL_MS)).toBeNull();
  });

  it("rejects tampering and other secrets", () => {
    const t = createSessionToken("me@example.com", SECRET, 1000);
    const [, exp, mac] = t.split(".");
    const forged = `${Buffer.from("evil@example.com").toString("base64url")}.${exp}.${mac}`;
    expect(readSessionToken(forged, SECRET, 2000)).toBeNull();
    expect(readSessionToken(t, "y".repeat(40), 2000)).toBeNull();
    expect(readSessionToken(undefined, SECRET)).toBeNull();
    expect(readSessionToken("a.b", SECRET)).toBeNull();
  });
});

describe("AttemptLimiter", () => {
  it("blocks after max failures within the window", () => {
    const l = new AttemptLimiter(3, 1000);
    for (let i = 0; i < 3; i++) l.fail("k", 0);
    expect(l.blocked("k", 500)).toBe(true);
    expect(l.blocked("k", 1500)).toBe(false);
  });
});
