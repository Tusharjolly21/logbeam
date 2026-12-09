import Link from "next/link";
import { BellIcon, CheckIcon, KeyIcon, MailIcon } from "@/components/icons";
import { AuthCard } from "../auth-card";

export default async function P({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const look = ((await searchParams).v ?? "a") as "now" | "a" | "b" | "c";
  return (
    <AuthCard
      look={look}
      icon={<CheckIcon />}
      title="Email confirmed"
      subtitle="Thanks. Password resets and usage alerts will reach you here."
      details={[
        { icon: <MailIcon />, label: "Email", value: <span className="inline-flex items-center gap-1.5 text-good"><CheckIcon width={14} height={14} />Confirmed</span> },
        { icon: <KeyIcon />, label: "Password resets", value: "On" },
        { icon: <BellIcon />, label: "Usage alerts", value: "80% and 100%" },
      ]}
    >
      <Link href="/login" className="btn btn-primary w-full !py-2.5">Log in</Link>
    </AuthCard>
  );
}
