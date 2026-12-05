import { visitorHue } from "@/lib/realtime/format";

/** A round avatar whose color comes from the visitor's label, so one visitor always looks the same. */
export function VisitorAvatar({ label, size = 28 }: { label: string; size?: number }) {
  const hue = visitorHue(label);
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
      style={{ width: size, height: size, background: `hsl(${hue} 70% 85%)`, color: `hsl(${hue} 50% 25%)` }}
    >
      {label.slice(-2)}
    </span>
  );
}
