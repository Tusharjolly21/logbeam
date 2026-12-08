import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupEnabled } from "@/lib/auth-core";
import { turnstileConfig } from "@/lib/turnstile";
import { AuthCard } from "../auth-card";
import { AuthForm } from "../login/login-form";
import { PersonIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign up · LogBeam" };

export default async function SignupPage() {
  if (!signupEnabled()) notFound();
  if (await currentUser()) redirect("/dashboard");
  return (
    <AuthCard icon={<PersonIcon />} title="Create your account" subtitle="Start measuring in a couple of minutes.">
      <AuthForm mode="signup" turnstileSiteKey={turnstileConfig()?.siteKey} />
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
