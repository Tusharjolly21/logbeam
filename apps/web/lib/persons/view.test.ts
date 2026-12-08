import { describe, expect, it } from "vitest";
import { groupByDay, personTitle, traitEntries, traitText } from "./view";

describe("person view", () => {
  it("names a person by name, then email, then user id", () => {
    expect(personTitle("u_1", { name: "Ada Okafor", email: "ada@x.example" })).toEqual({ title: "Ada Okafor", subtitle: "ada@x.example · u_1" });
    expect(personTitle("u_1", { first_name: "Ada", last_name: "Okafor" })).toEqual({ title: "Ada Okafor", subtitle: "u_1" });
    expect(personTitle("u_1", { email: "ada@x.example" })).toEqual({ title: "ada@x.example", subtitle: "u_1" });
    expect(personTitle("u_1", { plan: "pro" })).toEqual({ title: "u_1", subtitle: null });
  });

  it("lists traits with name and email first", () => {
    expect(traitEntries({ plan: "pro", email: "e", seats: 3, name: "n", beta: true })).toEqual([
      ["name", "n"],
      ["email", "e"],
      ["beta", "true"],
      ["plan", "pro"],
      ["seats", "3"],
    ]);
    expect(traitText({ a: 1 })).toBe('{"a":1}');
  });

  it("groups events by day in the site's time zone", () => {
    const days = groupByDay([{ ts: "2026-12-08T01:00:00Z" }, { ts: "2026-12-07T23:00:00Z" }, { ts: "2026-12-07T10:00:00Z" }], "Asia/Kolkata");
    expect(days.map((d) => d.events.length)).toEqual([2, 1]);
  });
});
