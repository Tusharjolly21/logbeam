import type { Metadata } from "next";
import Link from "next/link";
import { auth, currentUser } from "@/lib/auth";
import { AuthCard } from "../auth-card";
import { CheckIcon, MailIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm your email · LogBeam", referrer: "no-referrer" };

/**
 * Opening the emailed link confirms the address. If a mail scanner opened it first, the token is already
 * used, so a signed-in user whose address is verified still sees the success state.
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const result = typeof token === "string" && token ? await auth().service.verifyEmail(token) : null;
  const user = await currentUser();
  const verified = result?.ok || !!user?.emailVerifiedAt;
  const next = user ? { href: "/dashboard", label: "Go to your dashboard" } : { href: "/login", label: "Log in" };

  return verified ? (
    <AuthCard icon={<CheckIcon />} title="Email confirmed" subtitle="Thanks. Password resets and usage alerts will reach you here.">
      <Link href={next.href} className="btn btn-primary w-full !py-2.5">
        {next.label}
      </Link>
    </AuthCard>
  ) : (
    <AuthCard icon={<MailIcon />} title="This link does not work any more" subtitle="Confirmation links work once and expire after 24 hours.">
      <p className="text-sm text-muted">{user ? "Send a new one from the banner on your dashboard." : "Log in to send a new one."}</p>
      <Link href={next.href} className="btn btn-primary mt-6 w-full !py-2.5">
        {next.label}
      </Link>
    </AuthCard>
  );
}
