import { DEFAULT_CATALOG } from "@logbeam/billing";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Landing } from "@/components/landing/landing";
import { currentSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/auth-core";
import { FAQ } from "@/lib/marketing/content";
import { homeRoute } from "@/lib/marketing/home";
import { pricingView } from "@/lib/marketing/pricing";
import { homeJsonLd, homeMetadata, jsonLdScript } from "@/lib/marketing/seo";

// Reads the session cookie, so it is rendered per request.
export const dynamic = "force-dynamic";

export const metadata = homeMetadata();

/** "/": the landing page for visitors, the dashboard for people who are signed in. */
export default async function Home() {
  const jar = await cookies();
  if ((await homeRoute(jar.has(SESSION_COOKIE), currentSession)) === "dashboard") redirect("/dashboard");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd(process.env, DEFAULT_CATALOG, FAQ)) }} />
      <Landing pricing={pricingView(DEFAULT_CATALOG)} />
    </>
  );
}
