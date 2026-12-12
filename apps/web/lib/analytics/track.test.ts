import { describe, expect, it, vi } from "vitest";
import { sendTo, SIGNED_UP_PARAM, trackOnce, trackOwnEvent, withSignedUpMarker, type OnceStore, type TrackTarget } from "./track";

describe("sendTo", () => {
  it("queues calls made before the script loads, in the shape the script replays", () => {
    const target: TrackTarget = {};
    sendTo(target, "signup_completed");
    sendTo(target, "checkout_opened", { plan: "10k", interval: "month" });
    expect(target.logbeam?.q).toEqual([
      ["track", "signup_completed"],
      ["track", "checkout_opened", { plan: "10k", interval: "month" }],
    ]);
  });

  it("hands calls to the loaded script", () => {
    const logbeam = vi.fn();
    sendTo({ logbeam }, "checkout_completed");
    expect(logbeam).toHaveBeenCalledWith("track", "checkout_completed");
  });

  it("never throws when the script fails", () => {
    const logbeam = vi.fn(() => {
      throw new Error("blocked");
    });
    expect(() => sendTo({ logbeam }, "signup_completed")).not.toThrow();
  });
});

describe("trackOwnEvent", () => {
  it("does nothing on the server", () => {
    expect(typeof window).toBe("undefined");
    expect(() => trackOwnEvent("signup_completed")).not.toThrow();
  });
});

describe("withSignedUpMarker", () => {
  it("adds the marker the landing page looks for", () => {
    expect(withSignedUpMarker("/verify-email")).toBe("/verify-email?welcome=1");
    expect(withSignedUpMarker("/dashboard?x=1")).toBe("/dashboard?x=1&welcome=1");
    expect(SIGNED_UP_PARAM).toBe("welcome");
  });
});

describe("trackOnce", () => {
  const memory = (): OnceStore => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };

  it("sends an event once per tab, however often the page reloads", () => {
    const send = vi.fn();
    const store = memory();
    trackOnce("signup_completed", store, send);
    trackOnce("signup_completed", store, send);
    trackOnce("checkout_completed", store, send);
    expect(send.mock.calls).toEqual([["signup_completed"], ["checkout_completed"]]);
  });

  it("still sends when storage is missing or refuses", () => {
    const send = vi.fn();
    trackOnce("signup_completed", null, send);
    const refusing: OnceStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    trackOnce("signup_completed", refusing, send);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
