import { describe, expect, it } from "vitest";
import { visitorLabel } from "../journeys/label";
import { buyerWho } from "./buyer";

const ada = { id: "u1", name: "Ada Lovelace" };

describe("buyerWho", () => {
  it("names the payer from the provider first, with their email and the signed-in account", () => {
    expect(buyerWho("v1", { name: "A. King", email: "ada@example.com" }, ada)).toEqual({
      name: "A. King",
      detail: "ada@example.com · Signed in as Ada Lovelace",
      avatarSeed: "u1",
      person: ada,
    });
  });

  it("does not repeat the account when it has the payer's name", () => {
    expect(buyerWho("v1", { name: "Ada Lovelace", email: "ada@example.com" }, ada).detail).toBe("ada@example.com");
  });

  it("falls back to the signed-in account, then the payer's email", () => {
    expect(buyerWho("v1", null, ada)).toMatchObject({ name: "Ada Lovelace", detail: null, avatarSeed: "u1" });
    expect(buyerWho("v1", { name: "", email: "guest@example.com" })).toMatchObject({ name: "guest@example.com", detail: null, avatarSeed: "guest@example.com" });
    expect(buyerWho("v1", { name: "", email: "guest@example.com" }, ada)).toMatchObject({ name: "Ada Lovelace", detail: "guest@example.com" });
  });

  it("keeps the visitor name only when nobody said who paid", () => {
    expect(buyerWho("v1", null)).toEqual({ name: visitorLabel("v1"), detail: null, avatarSeed: visitorLabel("v1"), person: null });
  });
});
