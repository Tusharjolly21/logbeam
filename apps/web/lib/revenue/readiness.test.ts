import { describe, expect, it } from "vitest";
import { revenueEmptyState } from "./readiness";

const d = (s: string) => new Date(s);

describe("revenueEmptyState", () => {
  it("asks for setup when nothing can deliver a sale", () => {
    expect(revenueEmptyState([], null)).toEqual({ kind: "setup" });
  });

  it("still asks for setup while the only provider waits for its secret", () => {
    expect(revenueEmptyState([{ provider: "stripe", hasSecret: false, createdAt: d("2026-12-09") }], null)).toEqual({ kind: "setup" });
  });

  it("waits for the first sale once a provider has its secret", () => {
    const s = revenueEmptyState([{ provider: "dodo", hasSecret: true, createdAt: d("2026-12-09T10:00:00Z") }], null);
    expect(s).toEqual({ kind: "waiting", listening: [{ provider: "dodo", since: d("2026-12-09T10:00:00Z") }], unfinished: [], keySince: null });
  });

  it("waits for the first sale once a server key exists", () => {
    const s = revenueEmptyState([], { createdAt: d("2026-12-08") });
    expect(s).toMatchObject({ kind: "waiting", listening: [], keySince: d("2026-12-08") });
  });

  it("lists ready providers oldest first and names the unfinished ones", () => {
    const s = revenueEmptyState(
      [
        { provider: "stripe", hasSecret: true, createdAt: d("2026-12-09") },
        { provider: "polar", hasSecret: false, createdAt: d("2026-12-01") },
        { provider: "dodo", hasSecret: true, createdAt: d("2026-12-05") },
      ],
      null,
    );
    expect(s.kind === "waiting" && s.listening.map((l) => l.provider)).toEqual(["dodo", "stripe"]);
    expect(s.kind === "waiting" && s.unfinished).toEqual(["polar"]);
  });
});

describe("listWords", () => {
  it("joins with commas and a final and", async () => {
    const { listWords } = await import("./readiness");
    expect(listWords([])).toBe("");
    expect(listWords(["Dodo Payments"])).toBe("Dodo Payments");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
  });
});
