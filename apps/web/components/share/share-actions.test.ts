import { describe, expect, it, vi } from "vitest";
import { canShareFile, copyImage, shareFile } from "./share-actions";

const blob = new Blob([new Uint8Array([1])], { type: "image/png" });
const file = new File([blob], "a.png", { type: "image/png" });
class Item {
  constructor(public items: Record<string, Blob>) {}
}

describe("copyImage", () => {
  it("writes the PNG to the clipboard", async () => {
    const write = vi.fn(async () => {});
    expect(await copyImage(blob, { write }, Item as never)).toBe(true);
    expect((write.mock.calls[0] as unknown as [Item[]])[0][0]!.items).toEqual({ "image/png": blob });
  });

  it("answers false where images cannot be copied or the browser refuses", async () => {
    expect(await copyImage(blob, {}, Item as never)).toBe(false);
    expect(await copyImage(blob, { write: async () => {} }, undefined)).toBe(false);
    expect(await copyImage(blob, { write: async () => { throw new Error("denied"); } }, Item as never)).toBe(false);
  });
});

describe("canShareFile and shareFile", () => {
  it("offers the device's share sheet only where it takes files", () => {
    expect(canShareFile(file, { share: async () => {}, canShare: () => true })).toBe(true);
    expect(canShareFile(file, { share: async () => {}, canShare: () => false })).toBe(false);
    expect(canShareFile(file, { canShare: () => true })).toBe(false);
    expect(canShareFile(file, undefined)).toBe(false);
  });

  it("tells a closed share sheet from a failure", async () => {
    const abort = Object.assign(new Error("closed"), { name: "AbortError" });
    expect(await shareFile(file, "hi", { share: async () => {} })).toBe("shared");
    expect(await shareFile(file, "hi", { share: async () => { throw abort; } })).toBe("cancelled");
    expect(await shareFile(file, "hi", { share: async () => { throw new Error("no"); } })).toBe("failed");
    expect(await shareFile(file, "hi", {})).toBe("failed");
  });
});
