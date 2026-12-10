/** Fakes for the browser globals the tracker uses. Test-only: not part of the package entry. */
import type { BrowserLike, WindowLike } from "./core.js";

export function fakeEnv(dnt = false) {
  const sent: { url: string; body: any; unloading: boolean }[] = [];
  /** Set to true to act like a page the browser is prerendering; show() then opens it. */
  const prerender = { on: false, waiting: [] as (() => void)[] };
  const show = () => {
    prerender.on = false;
    for (const fn of prerender.waiting.splice(0)) fn();
  };
  const data = new Map<string, string>();
  const timers: (() => void)[] = [];
  let n = 0;
  const env: BrowserLike & { clock: number } = {
    location: { href: "https://example.com/pricing" },
    referrer: "https://news.example.org/",
    doNotTrack: dnt,
    clock: 1_000_000,
    now: () => env.clock,
    uuid: () => `123e4567-e89b-42d3-a456-4266141740${String(10 + n++)}`,
    storage: { get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) },
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => void timers.splice(0),
    send: (url, body, unloading) => void sent.push({ url, body: JSON.parse(body), unloading }),
    waitUntilShown: (fn) => prerender.on && prerender.waiting.push(fn) > 0,
  };
  const events = () => sent.flatMap((s) => s.body.events);
  return { env, sent, data, timers, events, prerender, show };
}

export function fakeWindow(env: { location: { href: string } }) {
  const listeners: Record<string, (() => void)[]> = {};
  const on = (t: string, fn: () => void) => void (listeners[t] ??= []).push(fn);
  const doc = { visibilityState: "visible", addEventListener: on };
  const win: WindowLike = {
    history: {
      pushState: (_s: unknown, _t: string, url: string) => void (env.location.href = new URL(url, env.location.href).href),
      replaceState: (_s: unknown, _t: string, url: string) => void (env.location.href = new URL(url, env.location.href).href),
    },
    addEventListener: on,
    document: doc,
  };
  const fire = (t: string) => listeners[t]?.forEach((fn) => fn());
  return { win, doc, fire };
}
