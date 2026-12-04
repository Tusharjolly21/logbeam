import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupEnabled } from "@/lib/auth-core";
import { AuthCard } from "../auth-card";
import { AuthForm } from "../login/login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign up · LogBeam" };

export default async function SignupPage() {
  if (!signupEnabled()) notFound();
  if (await currentUser()) redirect("/dashboard");
  return (
    <AuthCard subtitle="Create your account.">
      <AuthForm mode="signup" />
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
