import Link from "next/link";
import { readInstallStatus } from "@/lib/install-status";
import { installPath } from "@/lib/install/paths";

/** "Finish setup" chip in the header while a site has never sent an event (it is on hold). Renders nothing once live, or if storage is down. */
export async function SiteStatusChip({ siteId }: { siteId: string }) {
  const status = await readInstallStatus(siteId);
  if (status?.state !== "on_hold") return null;
  return (
    <Link
      href={installPath(siteId)}
      title="No visits yet. Open the three setup steps."
      className="chip shrink-0 !border-warning/35 !bg-warning/10 !text-warning transition-colors hover:!bg-warning/15"
    >
      <span className="size-1.5 rounded-full bg-warning" aria-hidden />
      Finish setup
    </Link>
  );
}
