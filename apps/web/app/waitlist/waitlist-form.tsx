"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { CheckIcon, MailIcon, PlayIcon } from "@/components/icons";
import { IconField } from "@/components/icon-field";
import { DEMO_LINK } from "@/lib/demo/public-demo";
import { TurnstileWidget } from "../login/turnstile-widget";
import { joinWaitlist, type WaitlistFormState } from "./actions";

/** The page the visitor came from on this site (the button they pressed), or "" when they came from elsewhere. */
function referrerPath(): string {
  try {
    const ref = new URL(document.referrer);
    return ref.origin === window.location.origin ? ref.pathname : "";
  } catch {
    return "";
  }
}

/** The email field and button; once joined, a short confirmation with the way to the live demo. */
export function WaitlistForm({ turnstileSiteKey }: { turnstileSiteKey?: string }) {
  const [state, action, pending] = useActionState<WaitlistFormState, FormData>(joinWaitlist, {});
  const [source, setSource] = useState("");
  useEffect(() => setSource(referrerPath()), []);

  if (state.joined)
    return (
      <div role="status" className="anim-rise">
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2/60 p-4">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-surface-1" aria-hidden>
            <CheckIcon width={15} height={15} strokeWidth={2.2} />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">You&apos;re on the list</span>
            <span className="mt-0.5 block break-words text-sm text-muted">
              We&apos;ll email <span className="font-medium text-ink">{state.email}</span> once, the day LogBeam opens.
            </span>
          </span>
        </div>
        <Link href={DEMO_LINK} className="btn btn-primary mt-5 w-full !py-2.5">
          <PlayIcon width={14} height={14} /> Try the live demo
        </Link>
        <Link href="/" className="btn mt-2 w-full !py-2.5">
          Back to the home page
        </Link>
      </div>
    );

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="source" value={source} />
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <IconField icon={<MailIcon />}>
          <input name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@company.com" defaultValue={state.email} required maxLength={254} className="field mt-1.5" />
        </IconField>
      </label>
      {turnstileSiteKey && <TurnstileWidget siteKey={turnstileSiteKey} resetKey={state} />}
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Joining…" : "Join the waitlist"}
      </button>
    </form>
  );
}
