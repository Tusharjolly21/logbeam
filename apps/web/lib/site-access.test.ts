import { describe, expect, it, vi } from "vitest";

const getCurrentWorkspace = vi.fn(async () => ({ id: "w1", name: "W", role: "owner" as const }));
const get = vi.fn(async (_w: string, id: string) => (id === "s1" ? { id: "s1" } : null));
vi.mock("server-only", () => ({}));
vi.mock("./auth", () => ({ getCurrentWorkspace }));
vi.mock("./sites", () => ({ sites: () => ({ get }) }));

const { editableSite } = await import("./site-access");
const { DEMO_READ_ONLY } = await import("./demo/public-demo");

describe("editableSite", () => {
  it("refuses any change to the public demo before asking who is signed in", async () => {
    expect(await editableSite("demo")).toEqual({ ok: false, error: DEMO_READ_ONLY });
    expect(getCurrentWorkspace).not.toHaveBeenCalled();
  });

  it("allows the workspace's own sites and refuses others", async () => {
    expect(await editableSite("s1")).toEqual({ ok: true, siteId: "s1" });
    expect(await editableSite("s2")).toEqual({ ok: false, error: "Site not found." });
  });

  it("refuses viewers", async () => {
    getCurrentWorkspace.mockResolvedValueOnce({ id: "w1", name: "W", role: "viewer" as never });
    expect(await editableSite("s1")).toEqual({ ok: false, error: "Viewers cannot change this site." });
  });
});
