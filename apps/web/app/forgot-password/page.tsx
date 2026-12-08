import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthCard } from "../auth-card";
import { ForgotPasswordForm } from "./forgot-form";
import { KeyIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reset your password · LogBeam" };

export default async function ForgotPasswordPage() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <AuthCard icon={<KeyIcon />} title="Reset your password" subtitle="Enter your account's email and we will send you a link to choose a new password.">
      <ForgotPasswordForm />
      <p className="mt-8 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
