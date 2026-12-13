import { SiteIcon } from "../site-icon";

/** Up to three site icons side by side, then the site's name or how many there are. Names show on hover and to screen readers. */
export function SiteStack({
  domains,
  total,
  remote,
}: {
  domains: readonly string[];
  total: number;
  remote: boolean;
}) {
  if (total === 0) return <span className="text-muted">No sites</span>;
  const shown = domains.slice(0, 3);
  return (
    <span
      className="inline-flex items-center gap-2 align-middle"
      title={domains.join(", ")}
    >
      <span
        className="flex items-center gap-1"
        aria-label={`Sites: ${domains.join(", ")}`}
        role="img"
      >
        {shown.map((d) => (
          <SiteIcon key={d} domain={d} size={22} remote={remote} />
        ))}
      </span>
      <span className="truncate text-muted">
        {total === 1 ? shown[0] : `${total} sites`}
      </span>
    </span>
  );
}
