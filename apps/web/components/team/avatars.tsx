import type { CSSProperties } from "react";
import { Avatar } from "../avatar";
import { LayersIcon, MailIcon } from "../icons";

const TONES = ["blue", "purple", "teal", "green", "orange", "red"] as const;

/** One of the six design tones, always the same for the same text. */
export function toneFor(seed: string): (typeof TONES)[number] {
  // FNV-1a: spreads short, similar strings (emails on one domain) across the tones.
  let h = 0x811c9dc5;
  for (const c of seed.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return TONES[h % TONES.length]!;
}

const fill = (tone: string): CSSProperties => ({
  backgroundImage: `linear-gradient(145deg, color-mix(in srgb, var(--tone-${tone}) 72%, white), var(--tone-${tone}))`,
});

/**
 * A person: their illustrated face (see components/avatar), picked from `seed`, their user id. `pending`
 * (an invitation not accepted yet) draws a dashed envelope instead, so people and invitations read
 * differently at a glance.
 */
export function PersonAvatar({ label, seed, size = 36, pending = false, ring }: { label: string; seed: string; size?: number; pending?: boolean; /** Outline in the colour behind it, to separate overlapping avatars. */ ring?: string }) {
  if (pending) {
    return (
      <span aria-hidden title={label} style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong bg-surface-2 text-muted">
        <MailIcon width={Math.round(size * 0.45)} height={Math.round(size * 0.45)} />
      </span>
    );
  }
  return <Avatar seed={seed} size={size} className={`shadow-[inset_0_0_0_1px_rgba(0,0,0,0.05)] ${ring ?? ""}`} />;
}

/** A workspace: a stack glyph on a rounded square in its tone (never a letter tile). */
export function WorkspaceTile({ id, size = 28 }: { /** Shown next to the tile by callers; the tile itself carries no letter. */ name: string; id: string; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), ...fill(toneFor(id)) }}
      className="flex shrink-0 items-center justify-center text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
    >
      <LayersIcon width={Math.round(size * 0.52)} height={Math.round(size * 0.52)} strokeWidth={1.6} />
    </span>
  );
}
