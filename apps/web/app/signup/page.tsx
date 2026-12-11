import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupEnabled } from "@/lib/auth-core";
import { turnstileConfig } from "@/lib/turnstile";
import { signupRoute, WAITLIST_PATH } from "@/lib/marketing/launch";
import { authMetadata } from "@/lib/marketing/seo";
import { AuthCard } from "../auth-card";
import { AuthForm } from "../login/login-form";
import { PersonIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = authMetadata({
  path: "/signup",
  title: "Sign up",
  description: "Create a LogBeam account: privacy-friendly analytics with a script under 2 KB. Free trial on any plan, nothing charged until it ends.",
});

export default async function SignupPage() {
  const route = signupRoute(signupEnabled());
  if (route === "not_found") notFound();
  if (route === "redirect") redirect(WAITLIST_PATH);
  if (await currentUser()) redirect("/dashboard");
  return (
    <AuthCard icon={<PersonIcon />} title="Create your account" subtitle="Start measuring in a couple of minutes.">
      <AuthForm mode="signup" turnstileSiteKey={turnstileConfig()?.siteKey} />
      <p className="mt-5 text-center text-xs leading-relaxed text-muted">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="font-medium text-ink hover:underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="font-medium text-ink hover:underline">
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
