import { describe, expect, it } from "vitest";
import { visitorLabel } from "./label";
import { visitorWho } from "./who";

describe("visitorWho", () => {
  it("uses the visitor name for anonymous visitors", () => {
    expect(visitorWho("abc")).toEqual({ name: visitorLabel("abc"), avatarSeed: visitorLabel("abc"), person: null });
  });
  it("uses the person's name and face when they are signed in", () => {
    const person = { id: "u_1", name: "Ada Lovelace" };
    expect(visitorWho("abc", person)).toEqual({ name: "Ada Lovelace", avatarSeed: "u_1", person });
  });
});
