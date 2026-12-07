/**
 * Avatars are drawn by our own server from a key, never by a third party. The key is a hash of
 * what identifies the person (a user id, a visitor label), so the URL carries no personal data
 * and the same person always gets the same face. Safe to import from client components.
 */

const KEY = /^[0-9a-f]{16}$/;

/** FNV-1a over the text, with a given offset basis, as 8 hex digits. */
function fnv(text: string, basis: number): string {
  let h = basis >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** 16 hex digits for a seed: two FNV-1a passes with different bases, so collisions are rare. */
export function avatarKey(seed: string): string {
  return fnv(seed, 2166136261) + fnv(seed, 0x9747b28c);
}

export function isAvatarKey(key: string): boolean {
  return KEY.test(key);
}

/** Where the face for `seed` is served (see app/api/avatar). */
export function avatarUrl(seed: string): string {
  return `/api/avatar/${avatarKey(seed)}`;
}
