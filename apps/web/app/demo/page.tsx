import { notFound, redirect } from "next/navigation";
import { PUBLIC_DEMO_PATH, publicDemoEnabled } from "@/lib/demo/public-demo";

export const dynamic = "force-dynamic";

/** DEMO_LINK (logbeam.io/demo): the website's short address for the public demo dashboard. */
export default function DemoPage() {
  if (!publicDemoEnabled()) notFound();
  redirect(PUBLIC_DEMO_PATH);
}
