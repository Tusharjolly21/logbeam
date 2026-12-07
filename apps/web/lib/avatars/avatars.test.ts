import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/avatar/[key]/route";
import { avatarKey, avatarUrl, isAvatarKey } from "./key";
import { avatarSvg } from "./svg";

describe("avatar keys", () => {
  it("are 16 hex digits, the same for the same seed", () => {
    expect(avatarKey("user_123")).toMatch(/^[0-9a-f]{16}$/);
    expect(avatarKey("user_123")).toBe(avatarKey("user_123"));
  });
  it("differ across seeds", () => {
    const keys = new Set(Array.from({ length: 500 }, (_, i) => avatarKey(`Visitor ${i}`)));
    expect(keys.size).toBe(500);
  });
  it("keep the seed out of the URL", () => {
    expect(avatarUrl("ada@example.com")).toBe(`/api/avatar/${avatarKey("ada@example.com")}`);
    expect(avatarUrl("ada@example.com")).not.toContain("ada");
  });
  it("only accept the key shape", () => {
    expect(isAvatarKey(avatarKey("x"))).toBe(true);
    for (const bad of ["", "ABCDEF0123456789", "0123", "../../etc/passwd", "0123456789abcdefg"]) expect(isAvatarKey(bad)).toBe(false);
  });
});

describe("avatarSvg", () => {
  it("draws the same face for the same key and another for another key", () => {
    const a = avatarSvg(avatarKey("a"))!;
    expect(a.startsWith("<svg")).toBe(true);
    expect(avatarSvg(avatarKey("a"))).toBe(a);
    expect(avatarSvg(avatarKey("b"))).not.toBe(a);
  });
  it("refuses a malformed key", () => {
    expect(avatarSvg("not-a-key")).toBeNull();
  });
});

describe("GET /api/avatar/<key>", () => {
  const get = (key: string) => GET(new Request(`http://x/api/avatar/${key}`), { params: Promise.resolve({ key }) });
  it("serves an SVG that may be cached for good and cannot run script", async () => {
    const res = await get(avatarKey("a"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(await res.text()).toContain("<svg");
  });
  it("answers 404 for anything else", async () => {
    expect((await get("nope")).status).toBe(404);
  });
});
