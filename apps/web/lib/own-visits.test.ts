import { createMemoryExclusionStore } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { leaveOutOwnVisits, noteOwnNetwork, ownNetwork } from "./own-visits";

const net = "2401:4900:8947:282a::/64";
const old = ["2401:4900:8947:282a:f866:83e3:330b:3714", "2401:4900:8947:282a:69f5:25fe:6f0a:d906"];
const today = "2401:4900:8947:282a:6014:25c9:7488:ada5";

describe("leaveOutOwnVisits", () => {
  it("IPv6: adds the /64 and removes the single addresses inside it, keeping other rules", async () => {
    const store = createMemoryExclusionStore();
    for (const value of old) await store.add("s1", { kind: "ip", value });
    await store.add("s1", { kind: "ip", value: "2001:db8::9" });
    await store.add("s1", { kind: "path", value: "/admin/**" });
    expect(await leaveOutOwnVisits(store, "s1", today)).toEqual({ ok: true, rule: net, replaced: 2 });
    expect((await store.list("s1")).map((r) => r.value).sort()).toEqual(["/admin/**", "2001:db8::9", net].sort());
  });

  it("IPv4: adds the address itself", async () => {
    const store = createMemoryExclusionStore();
    expect(await leaveOutOwnVisits(store, "s1", "203.0.113.7")).toEqual({ ok: true, rule: "203.0.113.7", replaced: 0 });
    expect((await store.list("s1")).map((r) => r.value)).toEqual(["203.0.113.7"]);
  });

  it("already left out for good: changes nothing", async () => {
    const store = createMemoryExclusionStore();
    await store.add("s1", { kind: "ip", value: net });
    expect(await leaveOutOwnVisits(store, "s1", today)).toEqual({ ok: true, rule: net, replaced: 0 });
    expect(await store.list("s1")).toHaveLength(1);
  });

  it("an unknown address is refused in words", async () => {
    const r = await leaveOutOwnVisits(createMemoryExclusionStore(), "s1", "unknown");
    expect(r.ok).toBe(false);
  });
});

describe("ownNetwork", () => {
  it("is the /64 for IPv6 and the address for IPv4; nothing for an unknown address", () => {
    expect(ownNetwork(today)).toEqual({ kind: "ip", value: net });
    expect(ownNetwork("198.51.100.4")).toEqual({ kind: "ip", value: "198.51.100.4" });
    expect(ownNetwork("unknown")).toBeNull();
  });
});

describe("noteOwnNetwork", () => {
  it("follows the household to a new IPv6 network the next day, on every site that switched it on", async () => {
    const store = createMemoryExclusionStore();
    await store.setAuto("s1", true);
    await store.setAuto("s2", true);
    expect(await noteOwnNetwork(store, ["s1", "s2", "s3"], today)).toEqual(["s1", "s2"]);
    // Airtel moved the home to another /64 overnight (Dec 13 -> Dec 15): covered as soon as the dashboard is open.
    expect(await noteOwnNetwork(store, ["s1", "s2", "s3"], "2401:4900:1c38:1fc4:a1b2:c3d4:e5f6:789")).toEqual(["s1", "s2"]);
    expect((await store.list("s1")).map((r) => r.value)).toEqual([net, "2401:4900:1c38:1fc4::/64"]);
    expect(await store.list("s3")).toEqual([]);
  });

  it("does nothing when the address is unknown", async () => {
    const store = createMemoryExclusionStore();
    await store.setAuto("s1", true);
    expect(await noteOwnNetwork(store, ["s1"], "unknown")).toEqual([]);
    expect(await store.list("s1")).toEqual([]);
  });
});
