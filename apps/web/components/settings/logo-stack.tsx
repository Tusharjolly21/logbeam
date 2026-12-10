import { BrandMark } from "@/components/brand-chip";
import type { MarkId } from "@/lib/icons/brands";

/** A few logos overlapping a little, each named on hover and for screen readers: "works with these". */
export function LogoStack({ label, marks }: { label: string; marks: readonly { name: string; mark: MarkId }[] }) {
  return (
    <span className="flex items-center" role="list" aria-label={`${label}: ${marks.map((m) => m.name).join(", ")}`}>
      {marks.map((m, i) => (
        <span
          key={m.name}
          role="listitem"
          title={m.name}
          aria-label={m.name}
          className="flex size-6 items-center justify-center rounded-full border border-line bg-[var(--surface-1)] shadow-[0_0_0_2px_var(--surface-1)]"
          style={{ marginLeft: i === 0 ? 0 : -6, zIndex: marks.length - i }}
        >
          <BrandMark id={m.mark} size={12} />
        </span>
      ))}
    </span>
  );
}
