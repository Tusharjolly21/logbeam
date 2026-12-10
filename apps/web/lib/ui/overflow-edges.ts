/** Which sides of a sideways-scrolling row have content hidden past them. */
export type OverflowEdges = "none" | "start" | "end" | "both";

/** One pixel of slack absorbs sub-pixel rounding, so a row that just fits never shows a fade. */
const SLACK = 1;

/** Reads a scroll container's position: more to the left ("start"), to the right ("end"), both or neither. */
export function overflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): OverflowEdges {
  if (scrollWidth - clientWidth <= SLACK) return "none";
  const before = scrollLeft > SLACK;
  const after = scrollLeft + clientWidth < scrollWidth - SLACK;
  return before && after ? "both" : before ? "start" : after ? "end" : "none";
}
