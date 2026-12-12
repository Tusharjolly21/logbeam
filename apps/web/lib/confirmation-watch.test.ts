import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAST_FOR_MS, FAST_POLL_MS, MAX_BACKOFF_MS, pollDelay, SLOW_POLL_MS, watchEmailConfirmation, type WatchDeps } from "./confirmation-watch";
import type { EmailStatus } from "./email-status";

describe("pollDelay", () => {
  it("checks every few seconds at first, then slows down for a forgotten tab", () => {
    expect(pollDelay(0, 0)).toBe(FAST_POLL_MS);
    expect(pollDelay(FAST_FOR_MS - 1, 0)).toBe(FAST_POLL_MS);
    expect(pollDelay(FAST_FOR_MS, 0)).toBe(SLOW_POLL_MS);
  });

  it("backs off after failed checks, up to a ceiling", () => {
    expect(pollDelay(0, 1)).toBe(FAST_POLL_MS * 2);
    expect(pollDelay(0, 2)).toBe(FAST_POLL_MS * 4);
    expect(pollDelay(0, 20)).toBe(MAX_BACKOFF_MS);
  });
});

/** A fake page: answers come from a queue, visibility and wake events are under the test's control. */
function harness(answers: (EmailStatus | null | Error)[]) {
  let visible = true;
  let wake: (() => void) | undefined;
  const check = vi.fn(async (): Promise<EmailStatus | null> => {
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) throw next;
    return next ?? null;
  });
  const onDone = vi.fn();
  const unsubscribe = vi.fn();
  const deps: WatchDeps = {
    check,
    onDone,
    isVisible: () => visible,
    onWake(fn) {
      wake = fn;
      return unsubscribe;
    },
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
  };
  return {
    deps,
    check,
    onDone,
    unsubscribe,
    setVisible(v: boolean) {
      visible = v;
    },
    wake: () => wake?.(),
  };
}

describe("watchEmailConfirmation", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-12T12:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("checks at once, keeps polling while waiting, and finishes the moment the address is confirmed elsewhere", async () => {
    const h = harness(["waiting", "waiting", "confirmed"]);
    watchEmailConfirmation(h.deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);
    expect(h.onDone).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
    expect(h.check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
    expect(h.check).toHaveBeenCalledTimes(3);
    expect(h.onDone.mock.calls).toEqual([["confirmed"]]);
    expect(h.unsubscribe).toHaveBeenCalledTimes(1);

    // Stopped: no more requests after that.
    await vi.advanceTimersByTimeAsync(SLOW_POLL_MS * 10);
    expect(h.check).toHaveBeenCalledTimes(3);
  });

  it("goes to sign-in when the session ended meanwhile", async () => {
    const h = harness(["signed-out"]);
    watchEmailConfirmation(h.deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.onDone.mock.calls).toEqual([["signed-out"]]);
  });

  it("does not poll while the tab is hidden, and checks the moment it is shown again", async () => {
    const h = harness(["waiting", "waiting", "confirmed"]);
    h.setVisible(false);
    watchEmailConfirmation(h.deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(SLOW_POLL_MS * 20);
    expect(h.check).toHaveBeenCalledTimes(1);

    // A wake while still hidden (e.g. "online") does nothing.
    h.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);

    h.setVisible(true);
    h.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
    expect(h.onDone.mock.calls).toEqual([["confirmed"]]);
  });

  it("checks at once when the page gets focus instead of waiting for the next poll", async () => {
    const h = harness(["waiting", "confirmed"]);
    watchEmailConfirmation(h.deps);
    await vi.advanceTimersByTimeAsync(0);
    h.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.onDone.mock.calls).toEqual([["confirmed"]]);
    expect(h.check).toHaveBeenCalledTimes(2);
  });

  it("never runs two checks at the same time", async () => {
    let release: (s: EmailStatus) => void = () => {};
    const h = harness(["waiting"]);
    h.check.mockImplementationOnce(() => new Promise<EmailStatus>((r) => (release = r)));
    watchEmailConfirmation(h.deps);
    h.wake();
    h.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);
    release("waiting");
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
    expect(h.check).toHaveBeenCalledTimes(2);
  });

  it("backs off while checks fail and recovers when they work again", async () => {
    const h = harness([null, new Error("offline"), "waiting", "confirmed"]);
    watchEmailConfirmation(h.deps);
    await vi.advanceTimersByTimeAsync(0); // null: 1 failure
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS * 2 - 1);
    expect(h.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); // throws: 2 failures
    expect(h.check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS * 4); // "waiting": back to normal
    expect(h.check).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
    expect(h.onDone.mock.calls).toEqual([["confirmed"]]);
  });

  it("stops cleanly when the page goes away, even with a check in flight", async () => {
    let release: (s: EmailStatus) => void = () => {};
    const h = harness(["confirmed"]);
    h.check.mockImplementationOnce(() => new Promise<EmailStatus>((r) => (release = r)));
    const stop = watchEmailConfirmation(h.deps);
    stop();
    expect(h.unsubscribe).toHaveBeenCalledTimes(1);
    release("confirmed");
    await vi.advanceTimersByTimeAsync(SLOW_POLL_MS * 4);
    expect(h.onDone).not.toHaveBeenCalled();
    expect(h.check).toHaveBeenCalledTimes(1);
  });
});
