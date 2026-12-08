"use client";

import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useActionState, useId, useState } from "react";
import { createLaunch, type LaunchFormState } from "@/app/dashboard/[siteId]/launch/actions";
import { PLATFORM_INFO } from "@/lib/launches/platforms";
import { DURATIONS, PLATFORMS, type Platform } from "@/lib/launches/types";
import { RocketIcon } from "../icons";
import { Segmented } from "../segmented";
import { PlatformMark } from "./platform-mark";

const SPRING = { type: "spring", stiffness: 520, damping: 36, mass: 0.8 } as const;
const DURATION_LABEL: Record<(typeof DURATIONS)[number], string> = { 12: "12 hours", 24: "24 hours", 48: "48 hours", 72: "3 days", 168: "7 days" };

/**
 * Start or schedule a launch: pick the platform from its logos (a ring springs to the pick), name it, link the
 * post, choose when and for how long, and which goal counts as a sign-up. Errors come back from the server action.
 */
export function LaunchForm({ siteId, goals, defaultGoalId }: { siteId: string; goals: { id: string; name: string }[]; defaultGoalId: string | null }) {
  const reduce = useReducedMotion();
  const scope = useId();
  const [state, action, pending] = useActionState<LaunchFormState, FormData>(createLaunch, {});
  const [platform, setPlatform] = useState<Platform>("producthunt");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [duration, setDuration] = useState("24");

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="siteId" value={siteId} />
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Where are you launching?</legend>
        <LayoutGroup id={scope}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PLATFORMS.map((p) => {
              const on = p === platform;
              return (
                <label key={p} className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-center text-xs font-medium transition-colors ${on ? "border-transparent text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink"}`}>
                  <input type="radio" name="platform" value={p} checked={on} onChange={() => setPlatform(p)} className="sr-only" />
                  {on && <motion.span layoutId="platform-ring" aria-hidden transition={reduce ? { duration: 0 } : SPRING} className="absolute inset-0 rounded-2xl bg-accent/[0.06] shadow-[0_0_0_1.5px_var(--accent)]" />}
                  <motion.span className="relative" animate={on && !reduce ? { scale: [1, 1.12, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
                    <PlatformMark platform={p} size={34} />
                  </motion.span>
                  <span className="relative">{p === "other" ? "Elsewhere" : PLATFORM_INFO[p].name}</span>
                </label>
              );
            })}
          </div>
        </LayoutGroup>
      </fieldset>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Name</span>
          <input name="name" maxLength={80} placeholder={PLATFORM_INFO[platform].defaultName} className="field w-full" autoComplete="off" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Link to the post (optional)</span>
          <input name="postUrl" type="url" inputMode="url" placeholder="https://" className="field w-full" autoComplete="off" spellCheck={false} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <div>
          <span className="mb-1 block text-xs font-medium text-muted">Starts</span>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="When the launch starts" items={[{ key: "now", label: "Now" }, { key: "later", label: "Later" }]} value={when} onChange={(k) => setWhen(k as typeof when)} />
            {when === "later" ? <input type="datetime-local" name="start" required aria-label="Start date and time, in the site's time zone" className="field" /> : <input type="hidden" name="start" value="now" />}
          </div>
        </div>
        <div className="min-w-0">
          <span className="mb-1 block text-xs font-medium text-muted">Lasts</span>
          <input type="hidden" name="duration" value={duration} />
          <div className="overflow-x-auto [scrollbar-width:none]">
            <Segmented label="How long the launch lasts" items={DURATIONS.map((d) => ({ key: String(d), label: DURATION_LABEL[d] }))} value={duration} onChange={setDuration} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block min-w-56">
          <span className="mb-1 block text-xs font-medium text-muted">Count as a sign-up</span>
          <select name="goalId" defaultValue={defaultGoalId ?? ""} className="field w-full">
            <option value="">No goal</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <motion.button type="submit" disabled={pending} className="btn btn-primary" whileTap={reduce ? undefined : { scale: 0.97 }}>
          <RocketIcon width={15} height={15} />
          {when === "now" ? "Start the launch" : "Schedule it"}
        </motion.button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
