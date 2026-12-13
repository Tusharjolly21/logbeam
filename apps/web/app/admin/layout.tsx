import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AppShell } from "@/components/shell/app-shell";
import { ClockProvider } from "@/components/viewer-clock";
import { requireAdmin } from "@/lib/admin/server";
import { viewerClock } from "@/lib/viewer-clock-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin · LogBeam",
  robots: { index: false, follow: false },
};

/** The owner's admin area: a 404 for everyone not on LOGBEAM_ADMIN_EMAILS. Each page checks again on its own. */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireAdmin();
  return (
    <AppShell email={user.email} site={null} nav={<AdminNav />}>
      <ClockProvider clock={await viewerClock("UTC")}>{children}</ClockProvider>
    </AppShell>
  );
}
