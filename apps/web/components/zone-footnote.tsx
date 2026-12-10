import Link from "next/link";

/**
 * The line under a chart that says which clock its days and hours follow, by name ("India Standard Time
 * (UTC+5:30)") rather than "the site's time zone", with a link to change it. `zone` is worked out on the server.
 */
export function ZoneFootnote({ zone, settingsHref }: { zone: string; settingsHref?: string }) {
  return (
    <p className="border-t border-line px-5 py-3 text-xs text-muted">
      Change compares with the previous period, up to the same point in time. Days and hours are in {zone}.
      {settingsHref && (
        <>
          {" "}
          <Link href={settingsHref} className="text-ink underline decoration-line underline-offset-2 hover:decoration-ink">
            Change time zone
          </Link>
        </>
      )}
    </p>
  );
}
