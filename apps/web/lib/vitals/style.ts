import type { VitalRating } from "../stats/vitals";

/** Label and colour classes per rating. Kept out of the client components so server pages can read it too. */
export const RATING: Record<VitalRating, { label: string; text: string; bg: string }> = {
  good: { label: "Good", text: "text-good", bg: "bg-good" },
  needs: { label: "Needs work", text: "text-warning", bg: "bg-warning" },
  poor: { label: "Poor", text: "text-critical", bg: "bg-critical" },
};
