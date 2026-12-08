import { describe, expect, it } from "vitest";
import { createLogBeam, depthOf, observeScroll, trackScroll, type ScrollEnv } from "./index";
import { fakeEnv } from "./testing";

describe("depthOf", () => {
  it("is the share of the page above the window's bottom edge", () => {
    expect(depthOf(0, 800, 3200)).toBe(25);
    expect(depthOf(1600, 800, 3200)).toBe(75);
    expect(depthOf(2400, 800, 3200)).toBe(100);
    expect(depthOf(5000, 800, 3200)).toBe(100); // overscroll
    expect(depthOf(0, 800, 600)).toBe(100); // fits the window
  });
});

function fakeScrollEnv(start = 20) {
  let depth = start;
  let onScroll = () => {};
  let leave = () => {};
  let arrive = () => {};
  const env: ScrollEnv = {
    depth: () => depth,
    onScroll: (fn) => (onScroll = fn),
    onNavigate: (l, a) => ((leave = l), (arrive = a)),
  };
  return {
    env,
    scrollTo: (d: number) => ((depth = d), onScroll()),
    leave: () => leave(),
    arrive: (d: number) => ((depth = d), arrive()),
  };
}

describe("observeScroll", () => {
  it("reports the deepest point once per page view", () => {
    const f = fakeScrollEnv();
    const reports: number[] = [];
    observeScroll((d) => reports.push(d), f.env);
    f.scrollTo(60);
    f.scrollTo(85);
    f.scrollTo(40); // scrolling back up doesn't lower it
    f.leave();
    f.leave(); // hidden, then closed: still one report
    expect(reports).toEqual([85]);
    // A single-page app moves on: the new page starts again.
    f.arrive(30);
    f.leave();
    expect(reports).toEqual([85, 30]);
  });
});

describe("trackScroll", () => {
  it("sends scroll_depth through the tracker", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env });
    const f = fakeScrollEnv(45);
    trackScroll(lb, f.env);
    f.leave();
    lb.flush(true);
    expect(events()).toMatchObject([{ type: "event", name: "scroll_depth", props: { depth: 45 } }]);
  });
});
