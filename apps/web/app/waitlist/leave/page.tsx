import type { Metadata } from "next";
import { BellIcon } from "@/components/icons";
import { AuthCard } from "../../auth-card";
import { LeaveForm } from "./leave-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leave the waitlist", robots: { index: false, follow: false } };

/** Opened from the welcome email. It asks first, so a mail scanner that follows the link removes nothing. */
export default async function LeaveWaitlistPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard icon={<BellIcon />} title="Leave the waitlist?" subtitle="We'll delete your email address and won't write to you again.">
      <LeaveForm token={typeof token === "string" ? token : ""} />
    </AuthCard>
  );
}
