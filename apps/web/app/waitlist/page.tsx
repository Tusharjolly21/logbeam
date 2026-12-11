import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DEFAULT_CATALOG } from "@logbeam/billing";
import { BellIcon } from "@/components/icons";
import { signupEnabled } from "@/lib/auth-core";
import { SIGNUP_PATH, waitlistRoute } from "@/lib/marketing/launch";
import { authMetadata } from "@/lib/marketing/seo";
import { turnstileConfig } from "@/lib/turnstile";
import { AuthCard } from "../auth-card";
import { WaitlistForm } from "./waitlist-form";

export const dynamic = "force-dynamic";
export const metadata = authMetadata({
  path: "/waitlist",
  title: "Join the waitlist",
  description: `LogBeam opens for new accounts soon: privacy-friendly analytics with a script under 2 KB. Join the waitlist and get an email the day your ${DEFAULT_CATALOG.trial.days}-day free trial can start.`,
});

export default function WaitlistPage() {
  const route = waitlistRoute(signupEnabled());
  if (route === "not_found") notFound();
  if (route === "redirect") redirect(SIGNUP_PATH);
  return (
    <AuthCard
      icon={<BellIcon />}
      title="Join the waitlist"
      subtitle={`LogBeam opens for new accounts soon. Leave your email and we'll write once, the day you can start your ${DEFAULT_CATALOG.trial.days}-day free trial.`}
    >
      <WaitlistForm turnstileSiteKey={turnstileConfig()?.siteKey} />
      <p className="mt-5 text-center text-xs leading-relaxed text-muted">
        We use your email only to tell you when LogBeam opens. See the{" "}
        <Link href="/privacy#waitlist" className="font-medium text-ink hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
