import { describe, expect, it } from "vitest";
import { checkoutBody, dodoErrorReason } from "./api-shapes";

describe("dodoErrorReason", () => {
  const res = (body: string) => new Response(body, { status: 400 });

  it("reads Dodo's code and message onto one line", async () => {
    expect(await dodoErrorReason(res(JSON.stringify({ code: "BUSINESS_NOT_VERIFIED", message: "Complete verification\nto go live" })))).toBe(
      "BUSINESS_NOT_VERIFIED: Complete verification to go live",
    );
    expect(await dodoErrorReason(res(JSON.stringify({ message: "Product   not\nfound" })))).toBe("Product not found");
    expect(await dodoErrorReason(res(JSON.stringify({ code: "X", message: "X" })))).toBe("X");
  });

  it("never echoes a body that is not Dodo's JSON error, and caps the length", async () => {
    expect(await dodoErrorReason(res("<html>gateway</html>"))).toBe("no reason given");
    expect(await dodoErrorReason(res(JSON.stringify({ detail: 1 })))).toBe("no reason given");
    expect(await dodoErrorReason(res("null"))).toBe("no reason given");
    expect((await dodoErrorReason(res(JSON.stringify({ message: "a".repeat(1000) })))).length).toBe(300);
  });
});

describe("checkoutBody", () => {
  it("is one product with the customer's email, the trial and the metadata", () => {
    expect(checkoutBody({ productId: "pdt_1", customerEmail: "a@b.co", returnUrl: "https://x/billing", trialDays: 14, metadata: { workspace_id: "w1" } })).toEqual({
      product_cart: [{ product_id: "pdt_1", quantity: 1 }],
      customer: { email: "a@b.co" },
      return_url: "https://x/billing",
      subscription_data: { trial_period_days: 14 },
      metadata: { workspace_id: "w1" },
    });
  });
});
