import { avatarSpec } from "@/lib/journeys/avatar";

/** A small illustrated face. It is derived from the visitor's label, so one visitor always looks the same. */
export function VisitorAvatar({ label, size = 28 }: { label: string; size?: number }) {
  const a = avatarSpec(label);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0 rounded-full">
      <rect width="32" height="32" fill={a.bg} />
      {a.hairStyle === "long" && <path d="M8.5 17.5c0-6 3-9 7.5-9s7.5 3 7.5 9v5h-15z" fill={a.hair} />}
      {a.hairStyle === "bun" && <circle cx="16" cy="7" r="3.2" fill={a.hair} />}
      <path d="M4 32c0-6.4 5.4-9.5 12-9.5S28 25.6 28 32z" fill={a.shirt} />
      <rect x="14" y="19" width="4" height="5" rx="1.5" fill={a.skin} />
      <circle cx="16" cy="14.5" r="6" fill={a.skin} />
      {a.hairStyle !== "bald" && <path d="M10 14c.2-4.2 2.6-6.5 6-6.5s5.8 2.3 6 6.5c-1.6-1.8-3.4-2.6-6-2.6S11.6 12.2 10 14z" fill={a.hair} />}
      <circle cx="13.8" cy="15" r=".8" fill="#2b2118" />
      <circle cx="18.2" cy="15" r=".8" fill="#2b2118" />
    </svg>
  );
}
