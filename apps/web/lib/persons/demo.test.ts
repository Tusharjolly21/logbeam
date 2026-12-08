import { describe, expect, it } from "vitest";
import { demoEvents } from "../stats/demo";
import { withDemoIdentities } from "./demo";
import { MemoryPersons } from "./memory";

describe("demo identities", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const persons = new MemoryPersons(withDemoIdentities(demoEvents("demo", now)));

  it("gives every demo signup a person with traits, some with two devices", async () => {
    const list = await persons.list("demo", { limit: 500, offset: 0 });
    expect(list.length).toBeGreaterThan(20);
    expect(list.some((p) => p.deviceCount > 1)).toBe(true);
    const one = await persons.get("demo", list[0]!.personId);
    expect(one?.properties).toMatchObject({ name: expect.any(String), email: expect.stringMatching(/@[a-z]+\.example$/), plan: expect.any(String) });
  });

  it("is the same on every run", () => {
    expect(withDemoIdentities(demoEvents("demo", now)).length).toBe(withDemoIdentities(demoEvents("demo", now)).length);
  });
});

describe("traitsOf", () => {
  it("reads the asked traits of several people, leaving out people without them", async () => {
    const persons = new MemoryPersons(withDemoIdentities(demoEvents("demo", new Date("2026-12-08T12:00:00Z"))));
    const [a, b] = await persons.list("demo", { limit: 2, offset: 0 });
    const got = await persons.traitsOf("demo", [a!.personId, b!.personId, "nobody"], ["name", "email"]);
    expect(Object.keys(got).sort()).toEqual([a!.personId, b!.personId].sort());
    expect(got[a!.personId]).toEqual({ name: expect.any(String), email: expect.any(String) });
  });
});
