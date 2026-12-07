import { describe, expect, it } from "vitest";
import { canGrant, canLeave, canManage, canManageMembers } from "./policy";

describe("team policy", () => {
  it("lets owners and admins manage members, not viewers", () => {
    expect([canManageMembers("owner"), canManageMembers("admin"), canManageMembers("viewer")]).toEqual([true, true, false]);
  });

  it("grants roles up to the actor's own, never owner", () => {
    expect(canGrant("owner", "admin")).toBe(true);
    expect(canGrant("admin", "admin")).toBe(true);
    expect(canGrant("admin", "viewer")).toBe(true);
    expect(canGrant("owner", "owner")).toBe(false);
    expect(canGrant("viewer", "viewer")).toBe(false);
  });

  it("changes or removes only members below the actor", () => {
    expect(canManage("owner", "admin")).toBe(true);
    expect(canManage("admin", "viewer")).toBe(true);
    expect(canManage("admin", "admin")).toBe(false);
    expect(canManage("admin", "owner")).toBe(false);
    expect(canManage("viewer", "viewer")).toBe(false);
  });

  it("lets everyone but the owner leave", () => {
    expect([canLeave("owner"), canLeave("admin"), canLeave("viewer")]).toEqual([false, true, true]);
  });
});
