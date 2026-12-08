import type { Metadata } from "next";
import { AuthCard } from "../auth-card";
import { ResetPasswordForm } from "./reset-form";
import { LockIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
// The token is in the URL: never send it to another site in a Referer header.
export const metadata: Metadata = { title: "Choose a new password · LogBeam", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard icon={<LockIcon />} title="Choose a new password" subtitle="You will be signed out everywhere else and signed in here.">
      <ResetPasswordForm token={typeof token === "string" ? token : ""} />
    </AuthCard>
  );
}
