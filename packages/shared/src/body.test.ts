import { describe, expect, it } from "vitest";
import { readTextCapped } from "./body";

/** A POST whose body arrives in chunks with no Content-Length, as chunked transfer encoding does. */
function chunked(parts: string[], onPull?: () => void): Request {
  const enc = new TextEncoder();
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      onPull?.();
      if (i < parts.length) c.enqueue(enc.encode(parts[i++]!));
      else c.close();
    },
  });
  return new Request("https://x.test/", { method: "POST", body, duplex: "half" } as RequestInit);
}

describe("readTextCapped", () => {
  it("returns the body when it fits, multi-byte characters included", async () => {
    expect(await readTextCapped(new Request("https://x.test/", { method: "POST", body: '{"text":"héllo ✓"}' }), 100)).toBe('{"text":"héllo ✓"}');
    expect(await readTextCapped(chunked(["ab", "cd"]), 4)).toBe("abcd");
    expect(await readTextCapped(new Request("https://x.test/"), 10)).toBe("");
  });

  it("refuses a declared length over the cap without reading", async () => {
    const req = new Request("https://x.test/", { method: "POST", body: "x", headers: { "content-length": "999999" } });
    expect(await readTextCapped(req, 10)).toBeNull();
  });

  it("stops reading a chunked body as soon as it passes the cap", async () => {
    let pulls = 0;
    const parts = Array.from({ length: 1000 }, () => "x".repeat(1024));
    expect(await readTextCapped(chunked(parts, () => pulls++), 4096)).toBeNull();
    expect(pulls).toBeLessThan(10);
  });

  it("counts bytes, not characters", async () => {
    expect(await readTextCapped(chunked(["✓✓"]), 5)).toBeNull(); // 6 bytes
    expect(await readTextCapped(chunked(["✓✓"]), 6)).toBe("✓✓");
  });
});
