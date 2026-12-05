import { visitorHue } from "@/lib/realtime/format";
import { PersonIcon } from "./icons";

/** A round avatar whose tint comes from the visitor's label, so one visitor always looks the same. */
export function VisitorAvatar({ label, size = 28 }: { label: string; size?: number }) {
  const hue = visitorHue(label);
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `hsl(${hue} 65% 55% / 0.16)`, color: `hsl(${hue} 60% 42%)`, boxShadow: `inset 0 0 0 1px hsl(${hue} 65% 55% / 0.35)` }}
    >
      <PersonIcon width={Math.round(size * 0.55)} height={Math.round(size * 0.55)} />
    </span>
  );
}
