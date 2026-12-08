"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { placePins, prepareDots, projectDots, startView, turn, type GlobePin, type GlobeView } from "@/lib/geo/globe";
import { orthographic, shadeLevels } from "@/lib/geo/world";

/** Degrees turned per second while idle. */
const SPIN = 6;
/** Seconds a ring takes to spread out from a pin. */
const RING_SECONDS = 2.4;
/** Seconds a flashed pin keeps its bright ring. */
const FLASH_SECONDS = 1.6;
/** Opacity bands for plain land dots, back edge to front. Drawing per band keeps it to a few fills a frame. */
const BANDS = 6;

interface Colors {
  land: string;
  pin: string;
  edge: string;
}

/**
 * Dotted globe on a canvas, turning slowly, with a pulsing pin on each country in `pins`. Drag or
 * use the arrow keys to turn it. It stops drawing when it is off screen or the tab is hidden, and
 * under reduced motion it holds still (it still turns when dragged). Colours come from the theme
 * and follow it when it changes.
 */
export function Globe({
  pins,
  label,
  tone = "teal",
  flash,
  spin = true,
  className = "",
}: {
  pins: readonly GlobePin[];
  /** What the globe shows, for screen readers. */
  label: string;
  tone?: Tone;
  /** Countries that just had activity: their pin flashes. Pass a new set to flash again. */
  flash?: ReadonlySet<string>;
  spin?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion() ?? false;
  const placed = useMemo(() => placePins(pins), [pins]);
  const levels = useMemo(() => shadeLevels(placed.map((p) => ({ country: p.country, value: p.weight }))), [placed]);

  // Everything the frame loop reads lives in refs, so new props never restart it.
  const state = useRef({
    view: startView(placed),
    placed,
    levels,
    flashes: new Map<string, number>(),
    dragging: false,
    redraw: () => {},
  });
  state.current.placed = placed;
  state.current.levels = levels;

  useEffect(() => {
    if (!flash) return;
    const now = performance.now();
    for (const c of flash) state.current.flashes.set(c.toUpperCase(), now);
    state.current.redraw();
  }, [flash]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const s = state.current;
    const dots = prepareDots();
    const buf = new Float64Array(dots.count * 4);
    let colors = readColors(canvas, tone);
    let size = 0;
    let dpr = 1;
    let visible = false;
    let frame = 0;
    let last = 0;

    const draw = (time: number) => {
      if (!size) return;
      const r = size / 2 - 6;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2, size / 2);

      // The sphere: a faint disc and rim, so the back of the globe reads as empty sea.
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = colors.land;
      ctx.globalAlpha = 0.035;
      ctx.fill();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = colors.edge;
      ctx.lineWidth = 1;
      ctx.stroke();

      const n = projectDots(buf, dots, s.view, r);
      const dotR = Math.max(0.7, r * 0.0085);
      const plain: Path2D[] = Array.from({ length: BANDS }, () => new Path2D());
      const tinted: Path2D[] = Array.from({ length: 5 }, () => new Path2D());
      for (let i = 0; i < n; i++) {
        const x = buf[i * 4]!;
        const y = buf[i * 4 + 1]!;
        const z = buf[i * 4 + 2]!;
        const level = s.levels.get(dots.country[buf[i * 4 + 3]!]!) ?? 0;
        // Dots shrink toward the rim, as the rows they sit in crowd together there.
        const rr = dotR * (0.3 + 0.7 * z);
        const path = level ? tinted[level]! : plain[Math.min(BANDS - 1, Math.floor(z * BANDS))]!;
        path.moveTo(x + rr, y);
        path.arc(x, y, rr, 0, Math.PI * 2);
      }
      ctx.fillStyle = colors.land;
      plain.forEach((p, band) => {
        ctx.globalAlpha = 0.06 + (0.46 * (band + 1)) / BANDS;
        ctx.fill(p);
      });
      ctx.fillStyle = colors.pin;
      tinted.forEach((p, level) => {
        if (!level) return;
        ctx.globalAlpha = 0.35 + 0.16 * level;
        ctx.fill(p);
      });

      // Pins: a glowing dot and a ring that spreads out from it, staggered so they do not beat together.
      const seconds = time / 1000;
      s.placed.forEach((pin, i) => {
        const p = orthographic(pin.lon, pin.lat, s.view.lon, s.view.lat, r);
        if (p.z <= 0.05) return;
        const fade = Math.min(1, p.z * 3);
        const core = 2.2 + 2.6 * pin.weight;
        const flashedAt = s.flashes.get(pin.country);
        const flashing = flashedAt !== undefined && time - flashedAt < FLASH_SECONDS * 1000;
        if (!reduce || flashing) {
          const phase = flashing ? (time - flashedAt!) / (FLASH_SECONDS * 1000) : (seconds / RING_SECONDS + i * 0.37) % 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, core + (flashing ? 18 : 10 + 6 * pin.weight) * phase, 0, Math.PI * 2);
          ctx.strokeStyle = colors.pin;
          ctx.lineWidth = flashing ? 2 : 1.2;
          ctx.globalAlpha = (1 - phase) * (flashing ? 0.9 : 0.55) * fade;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, core * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = colors.pin;
        ctx.globalAlpha = 0.16 * fade;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, core, 0, Math.PI * 2);
        ctx.globalAlpha = fade;
        ctx.fill();
      });
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const moving = () => !reduce || s.dragging || [...s.flashes.values()].some((t) => performance.now() - t < FLASH_SECONDS * 1000);

    const loop = (time: number) => {
      frame = 0;
      const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
      last = time;
      if (spin && !reduce && !s.dragging) s.view = turn(s.view, SPIN * dt, 0);
      draw(time);
      if (visible && moving()) frame = requestAnimationFrame(loop);
      else last = 0;
    };

    const start = () => {
      if (!frame && visible) frame = requestAnimationFrame(loop);
    };
    s.redraw = start;

    const resize = () => {
      const width = canvas.clientWidth;
      if (!width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      size = width;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(width * dpr);
      draw(performance.now());
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting) && document.visibilityState === "visible";
      if (visible) start();
    });
    io.observe(canvas);
    const onVisibility = () => {
      visible = document.visibilityState === "visible" && canvas.getBoundingClientRect().bottom > 0;
      if (visible) start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const recolor = () => {
      colors = readColors(canvas, tone);
      draw(performance.now());
    };
    const mo = new MutationObserver(recolor);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", recolor);

    // Turning by hand: a drag across the globe's width turns it about half way round.
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      from = { x: e.clientX, y: e.clientY };
      s.dragging = true;
      canvas.setPointerCapture(e.pointerId);
      start();
    };
    const move = (e: PointerEvent) => {
      if (!from || !size) return;
      const k = 180 / size;
      s.view = turn(s.view, -(e.clientX - from.x) * k, (e.clientY - from.y) * k);
      from = { x: e.clientX, y: e.clientY };
      start();
    };
    const up = () => {
      from = null;
      s.dragging = false;
    };
    const key = (e: KeyboardEvent) => {
      const step = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
      if (!step) return;
      e.preventDefault();
      s.view = turn(s.view, step[0]!, step[1]!);
      draw(performance.now());
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("keydown", key);

    return () => {
      cancelAnimationFrame(frame);
      s.redraw = () => {};
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      scheme.removeEventListener("change", recolor);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("keydown", key);
    };
  }, [reduce, spin, tone]);

  // New pins redraw a still globe at once; a turning one picks them up on its next frame.
  useEffect(() => state.current.redraw(), [placed]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`${label} Drag or use the arrow keys to turn it.`}
      tabIndex={0}
      className={`block aspect-square w-full cursor-grab touch-pan-y select-none rounded-full text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:cursor-grabbing ${className}`}
    />
  );
}

/** Theme colours as the canvas needs them: resolved strings, read from CSS so light and dark both work. */
function readColors(el: HTMLElement, tone: Tone): Colors {
  const css = getComputedStyle(el);
  const land = css.color || "#888";
  return { land, edge: land, pin: css.getPropertyValue(`--tone-${tone}`).trim() || "#1fb0c8" };
}

export type { GlobePin, GlobeView };
