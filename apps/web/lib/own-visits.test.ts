import { createMemoryExclusionStore } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { leaveOutOwnVisits } from "./own-visits";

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
