import type { Subscription } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { accountErrorMessage, deletionView } from "./account-core";

const ws = (id: string, role: "owner" | "admin" | "viewer" = "owner") => ({ id, name: id, role });
const sub = (status: Subscription["status"], provider: string | null = "dodo"): Subscription => ({
  workspaceId: "x", planId: "1m", interval: "month", status, provider, providerSubscriptionId: provider ? "s" : null,
  providerCustomerId: null, trialEndsAt: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: new Date(),
});

describe("deletionView", () => {
  it("blocks on shared workspaces the account owns", async () => {
    const v = await deletionView({ deletes: [ws("a")], leaves: [ws("b", "viewer")], blocking: [ws("c")] }, null);
    expect(v.blockers).toEqual([{ workspace: ws("c"), reason: "has_members" }]);
    expect(v.deletes).toEqual([ws("a")]);
    expect(v.leaves).toEqual([ws("b", "viewer")]);
  });

  it("blocks on a workspace to be deleted whose paid plan still charges", async () => {
    const subs: Record<string, Subscription | null> = { paid: sub("active"), trial: sub("trialing", null), done: sub("cancelled"), none: null };
    const v = await deletionView({ deletes: Object.keys(subs).map((id) => ws(id)), leaves: [], blocking: [] }, async (id) => subs[id] ?? null);
    expect(v.blockers).toEqual([{ workspace: ws("paid"), reason: "still_billing" }]);
  });

  it("ignores billing when it is off", async () => {
    expect((await deletionView({ deletes: [ws("a")], leaves: [], blocking: [] }, null)).blockers).toEqual([]);
  });
});

describe("accountErrorMessage", () => {
  it("speaks about the current password", () => {
    expect(accountErrorMessage("invalid_credentials")).toMatch(/current password/);
    expect(accountErrorMessage("owns_shared_workspace")).toMatch(/owner/);
  });
});
