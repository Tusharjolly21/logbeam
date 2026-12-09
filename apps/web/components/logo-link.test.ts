import { describe, expect, it, vi } from "vitest";
import { blurAfterPointerClick } from "./logo-link";

const target = () => ({ blur: vi.fn() }) as unknown as HTMLElement & { blur: ReturnType<typeof vi.fn> };

describe("blurAfterPointerClick", () => {
  it("drops focus after a mouse or touch click, so no focus ring is left around the logo", () => {
    const el = target();
    blurAfterPointerClick({ detail: 1, currentTarget: el });
    expect(el.blur).toHaveBeenCalledOnce();
  });

  it("keeps focus when the link was pressed with the keyboard", () => {
    const el = target();
    blurAfterPointerClick({ detail: 0, currentTarget: el });
    expect(el.blur).not.toHaveBeenCalled();
  });
});
