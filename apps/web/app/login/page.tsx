import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupEnabled } from "@/lib/auth-core";
import { AuthCard } from "../auth-card";
import { AuthForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Log in · LogBeam" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <AuthCard title="Welcome back" subtitle="Log in to see your analytics.">
      <AuthForm mode="login" />
      {signupEnabled() && (
        <p className="mt-8 text-center text-sm text-muted">
          No account yet?{" "}
          <Link href="/signup" className="font-medium text-accent hover:underline">
            Sign up
          </Link>
        </p>
      )}
    </AuthCard>
  );
}
