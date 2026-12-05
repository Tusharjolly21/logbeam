/** Everything needed to draw one illustrated visitor face. Colours are fixed, so the look is the same in light and dark. */
export interface AvatarSpec {
  /** Background tile. */
  bg: string;
  skin: string;
  hair: string;
  shirt: string;
  hairStyle: "short" | "long" | "bun" | "bald";
}

const BACKGROUNDS = ["#dff3e4", "#dbe9fb", "#fbe0dc", "#e8dff7", "#fdecd0"] as const;
const SKINS = ["#f6d3b8", "#e8b48f", "#c98c63", "#9a6240", "#6f4430"] as const;
const HAIRS = ["#2b2118", "#4a2f1d", "#7a4a25", "#b27a3b", "#1a1a1a"] as const;
const SHIRTS = ["#3b82f6", "#e4684f", "#35a46a", "#8b5cf6", "#f0a23b"] as const;
const STYLES: readonly AvatarSpec["hairStyle"][] = ["short", "long", "bun", "short", "bald"];

/** FNV-1a, so the same label always gives the same face. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** A face for a visitor label such as "Visitor 1845". Each feature draws from its own part of the hash. */
export function avatarSpec(label: string): AvatarSpec {
  const h = hash(label);
  const pick = <T,>(list: readonly T[], shift: number): T => list[(h >>> shift) % list.length]!;
  return {
    bg: pick(BACKGROUNDS, 0),
    skin: pick(SKINS, 3),
    hair: pick(HAIRS, 6),
    shirt: pick(SHIRTS, 9),
    hairStyle: pick(STYLES, 12),
  };
}
