"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckIcon } from "@/components/icons";
import { leaveWaitlist, type LeaveFormState } from "../actions";

export function LeaveForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<LeaveFormState, FormData>(leaveWaitlist, {});
  if (state.done)
    return (
      <div role="status" className="anim-rise">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CheckIcon width={15} height={15} strokeWidth={2.2} aria-hidden /> Done. Your email is off the list.
        </p>
        <Link href="/" className="btn mt-5 w-full !py-2.5">
          Back to the home page
        </Link>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Removing…" : "Leave the waitlist"}
      </button>
      <Link href="/" className="btn w-full !py-2.5">
        Stay on the list
      </Link>
    </form>
  );
}
