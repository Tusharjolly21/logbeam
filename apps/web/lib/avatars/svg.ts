import { createAvatar } from "@dicebear/core";
import * as notionists from "@dicebear/notionists";
import { isAvatarKey } from "./key";

/** Soft tiles behind the faces, the same in light and dark. */
export const AVATAR_BACKGROUNDS = ["dff3e4", "dbe9fb", "fbe0dc", "e8dff7", "fdecd0"] as const;

/**
 * The face for an avatar key: "Notionists" by Zoish (CC0 1.0, https://heyzoish.gumroad.com/l/notionists),
 * drawn with DiceBear (MIT). Slightly zoomed so faces still read at 28px. Null for a malformed key.
 */
export function avatarSvg(key: string): string | null {
  if (!isAvatarKey(key)) return null;
  return createAvatar(notionists, { seed: key, backgroundColor: [...AVATAR_BACKGROUNDS], scale: 140, translateY: 12 }).toString();
}
