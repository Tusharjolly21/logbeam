import { requireUser } from "@/lib/auth";
import { redirectToFirstSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export default async function DashboardIndex() {
  await requireUser();
  return redirectToFirstSite();
}
