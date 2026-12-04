import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Log in · LogBeam" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface-1 p-8 shadow-sm">
        <div className="mb-6">
          <div className="text-lg font-semibold tracking-tight">LogBeam</div>
          <p className="mt-1 text-sm text-muted">Log in to see your analytics.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
