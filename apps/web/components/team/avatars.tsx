import type { CSSProperties } from "react";
import { Avatar } from "../avatar";

const TONES = ["blue", "purple", "teal", "green", "orange", "red"] as const;

/** One of the six design tones, always the same for the same text. */
export function toneFor(seed: string): (typeof TONES)[number] {
  // FNV-1a: spreads short, similar strings (emails on one domain) across the tones.
  let h = 0x811c9dc5;
  for (const c of seed.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return TONES[h % TONES.length]!;
}

/** "Ada Lovelace" -> "AL", "ada@acme.dev" -> "A". */
export function initials(nameOrEmail: string): string {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0]! : nameOrEmail;
  const words = base.split(/[\s._-]+/).filter(Boolean);
  if (!nameOrEmail.includes("@") && words.length > 1) return (words[0]![0]! + words.at(-1)![0]!).toUpperCase();
  return (words[0]?.[0] ?? "?").toUpperCase();
}

const fill = (tone: string): CSSProperties => ({
  backgroundImage: `linear-gradient(145deg, color-mix(in srgb, var(--tone-${tone}) 72%, white), var(--tone-${tone}))`,
});

/**
 * A person: their illustrated face (see components/avatar), picked from `seed`, their user id. `pending`
 * (an invitation not accepted yet) draws dashed initials instead, so people and invitations read
 * differently at a glance.
 */
export function PersonAvatar({ label, seed, size = 36, pending = false, ring }: { label: string; seed: string; size?: number; pending?: boolean; /** Outline in the colour behind it, to separate overlapping avatars. */ ring?: string }) {
  if (pending) {
    return (
      <span aria-hidden style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} className="flex shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong bg-surface-2 font-semibold text-muted">
        {initials(label)}
      </span>
    );
  }
  return <Avatar seed={seed} size={size} className={`shadow-[inset_0_0_0_1px_rgba(0,0,0,0.05)] ${ring ?? ""}`} />;
}

/** A workspace: its first letter on a rounded square in its tone. */
export function WorkspaceTile({ name, id, size = 28 }: { name: string; id: string; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44), borderRadius: Math.round(size * 0.3), ...fill(toneFor(id)) }}
      className="flex shrink-0 items-center justify-center font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
