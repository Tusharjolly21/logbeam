import Link from "next/link";
import { readInstallStatus } from "@/lib/install-status";

/** "On hold" chip in the header while a site has never sent an event. Renders nothing once live, or if storage is down. */
export async function SiteStatusChip({ siteId }: { siteId: string }) {
  const status = await readInstallStatus(siteId);
  if (status?.state !== "on_hold") return null;
  return (
    <Link
      href={`/dashboard/${siteId}/settings#install`}
      title="No events received yet. Open the install check."
      className="chip shrink-0 !border-warning/35 !bg-warning/10 !text-warning transition-colors hover:!bg-warning/15"
    >
      <span className="size-1.5 rounded-full bg-warning" aria-hidden />
      On hold
    </Link>
  );
}
