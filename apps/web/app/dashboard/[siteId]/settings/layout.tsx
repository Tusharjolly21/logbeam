import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { isPublicDemo, PUBLIC_DEMO_PATH } from "@/lib/demo/public-demo";
import { PageHeader } from "@/components/shell/page-header";
import { SettingsMenu } from "@/components/shell/settings-menu";

/** Every settings page of a site: one title, the settings menu, then the page. */
export default async function SiteSettingsLayout({ children, params }: { children: ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  // The public demo has nothing to set up: links that lead here go back to its overview.
  if (isPublicDemo(siteId)) redirect(PUBLIC_DEMO_PATH);
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="settings-layout">
        <SettingsMenu siteId={siteId} />
        <div className="min-w-0 max-w-3xl space-y-5">{children}</div>
      </div>
    </div>
  );
}
