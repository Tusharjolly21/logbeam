import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/card";
import { currentUser } from "@/lib/auth";
import { signupEnabled } from "@/lib/auth-core";
import { safeNextPath } from "@/lib/teams-core";
import { authMetadata } from "@/lib/marketing/seo";
import { AuthCard } from "../auth-card";
import { AuthForm } from "./login-form";
import { EnterIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = authMetadata({ path: "/login", title: "Log in", description: "Log in to LogBeam to see your web and product analytics." });

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string; deleted?: string }> }) {
  const { next: rawNext, email, deleted } = await searchParams;
  const next = rawNext ? safeNextPath(rawNext) : undefined;
  if (await currentUser()) redirect(next ?? "/dashboard");
  return (
    <AuthCard icon={<EnterIcon />} title="Welcome back" subtitle="Log in to see your analytics.">
      {deleted === "1" && (
        <div className="mb-6">
          <Notice tone="good" title="Your account was deleted.">
            Thanks for trying LogBeam.
          </Notice>
        </div>
      )}
      <AuthForm mode="login" next={next} email={typeof email === "string" ? email : undefined} />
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
