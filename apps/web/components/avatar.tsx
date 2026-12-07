import { avatarUrl } from "@/lib/avatars/key";

/**
 * An illustrated face for a person or a visitor, served by our own /api/avatar route. `seed` is
 * whatever identifies them (a user id, a visitor label): the same seed always gives the same face.
 */
export function Avatar({ seed, size = 28, className = "" }: { seed: string; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a tiny cached SVG; the image optimizer would only add a hop.
    <img
      src={avatarUrl(seed)}
      alt=""
      aria-hidden
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none rounded-full bg-tray ${className}`}
    />
  );
}
