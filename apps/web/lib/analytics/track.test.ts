import { afterEach, describe, expect, it, vi } from "vitest";
import { attachOwnTracker, resetOwnTrackerForTests, SIGNED_UP_PARAM, trackOnce, trackOwnEvent, withSignedUpMarker, type OnceStore } from "./track";

describe("trackOwnEvent", () => {
  afterEach(() => {
    resetOwnTrackerForTests();
    vi.unstubAllGlobals();
  });

  it("sends straight to the tracker once it has started, with facts when the event has any", () => {
    const track = vi.fn();
    attachOwnTracker({ track });
    trackOwnEvent("signup_completed");
    trackOwnEvent("checkout_opened", { plan: "300K", interval: "month" });
    expect(track.mock.calls).toEqual([["signup_completed"], ["checkout_opened", { plan: "300K", interval: "month" }]]);
  });

  it("queues calls made in the browser before the tracker starts, and sends them when it does", () => {
    vi.stubGlobal("window", {});
    trackOwnEvent("checkout_completed");
    const track = vi.fn();
    attachOwnTracker({ track });
    expect(track).toHaveBeenCalledWith("checkout_completed");
  });

  it("keeps nothing on the server, so requests never share state", () => {
    trackOwnEvent("signup_completed");
    const track = vi.fn();
    attachOwnTracker({ track });
    expect(track).not.toHaveBeenCalled();
  });

  it("never throws when the tracker fails", () => {
    attachOwnTracker({
      track: () => {
        throw new Error("blocked");
      },
    });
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
