import { techParts } from "@/lib/dashboard/tech";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { dimensionMark } from "./dimension-mark";

/**
 * Browser, OS and device as a row of the same icons the overview panels use, each named in its
 * tooltip and for screen readers. With `labels`, each icon is followed by its name.
 */
export function TechMarks({
  browser,
  os,
  device,
  labels = false,
}: {
  browser: string;
  os: string;
  device: string;
  labels?: boolean;
}) {
  const parts = techParts({ browser, os, device });
  if (parts.length === 0) return <span className="text-muted">–</span>;
  const remote = remoteIconsEnabled();
  return (
    <span className={`inline-flex max-w-full items-center align-middle ${labels ? "flex-wrap gap-x-3 gap-y-1" : "shrink-0 gap-1.5 whitespace-nowrap"}`}>
      {parts.map((p) =>
        labels ? (
          <span key={p.dimension} className="inline-flex min-w-0 items-center gap-1.5">
            {dimensionMark(p.dimension, p.value, { remote })}
            <span className="truncate">{p.label}</span>
          </span>
        ) : (
          <span key={p.dimension} role="img" aria-label={p.label} title={p.label} className="inline-flex">
            {dimensionMark(p.dimension, p.value, { remote })}
          </span>
        ),
      )}
    </span>
  );
}
