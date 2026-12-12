"use client";

import { useActionState, useEffect, useState } from "react";
import { CheckIcon, MailIcon, PersonIcon } from "@/components/icons";
import { IconField } from "@/components/icon-field";
import { Icon } from "@/components/landing/icon";
import { CONTACT_TOPICS, HONEYPOT_FIELD, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, MIN_MESSAGE_LENGTH, type ContactTopic } from "@/lib/contact/core";
import { REPLY_TIME, SUPPORT_EMAIL } from "@/lib/marketing/company";
import { TurnstileWidget } from "../login/turnstile-widget";
import { sendContact, type ContactFormState } from "./actions";

/** The contact form: a topic, who you are, the message. Once sent, a short confirmation. */
export function ContactForm({ turnstileSiteKey, initialTopic = "support" }: { turnstileSiteKey?: string; initialTopic?: ContactTopic }) {
  const [state, action, pending] = useActionState<ContactFormState, FormData>(sendContact, {});
  // When the form was shown. Set after hydration, so a page served from cache still measures from the visit.
  const [started, setStarted] = useState("");
  useEffect(() => setStarted(String(Date.now())), [state]);
  const v = state.values;

  if (state.sent)
    return (
      <div role="status" className="anim-rise flex flex-col items-center px-2 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-ink text-surface-1" aria-hidden>
          <CheckIcon width={20} height={20} strokeWidth={2.2} />
        </span>
        <h2 className="mt-5 font-display text-2xl font-semibold tracking-[-0.02em]">Message sent</h2>
        <p className="mt-2 max-w-sm text-[0.95rem] leading-relaxed text-muted">
          Thanks{v?.name ? `, ${v.name.split(" ")[0]}` : ""}. A person will reply to <span className="font-medium text-ink">{v?.email}</span> {REPLY_TIME}.
        </p>
      </div>
    );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="started" value={started} />
      {/* Hidden from people and screen readers; bots fill every field they find. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">What is it about?</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CONTACT_TOPICS.map((t) => (
            <label
              key={t.id}
              className="flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-sm transition-colors hover:border-line-strong has-[:checked]:border-accent/50 has-[:checked]:bg-accent/[0.05] has-[:focus-visible]:shadow-[0_0_0_3px_var(--accent-wash)]"
            >
              <input type="radio" name="topic" value={t.id} defaultChecked={(v?.topic ?? initialTopic) === t.id} className="peer sr-only" />
              <span className="icon-tile flex size-7 shrink-0 items-center justify-center rounded-[9px] peer-checked:!text-accent [&>svg]:size-[15px]" aria-hidden>
                <Icon name={t.icon} />
              </span>
              <span className="min-w-0 truncate">{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="text-sm font-medium">
            Name <span className="font-normal text-muted">(optional)</span>
          </span>
          <IconField icon={<PersonIcon />}>
            <input name="name" type="text" autoComplete="name" maxLength={MAX_NAME_LENGTH} defaultValue={v?.name} placeholder="Ada Lovelace" className="field" />
          </IconField>
        </label>
        <label className="block min-w-0">
          <span className="text-sm font-medium">Email</span>
          <IconField icon={<MailIcon />}>
            <input
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              maxLength={254}
              defaultValue={v?.email}
              placeholder="you@company.com"
              aria-invalid={state.field === "email" || undefined}
              className="field"
            />
          </IconField>
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-medium">Message</span>
        <textarea
          name="message"
          required
          minLength={MIN_MESSAGE_LENGTH}
          maxLength={MAX_MESSAGE_LENGTH}
          rows={6}
          defaultValue={v?.message}
          placeholder="How can we help? If it's about a charge, include the date or invoice number."
          aria-invalid={state.field === "message" || undefined}
          className="field mt-1.5 min-h-36 resize-y leading-relaxed"
        />
      </label>

      {turnstileSiteKey && <TurnstileWidget siteKey={turnstileSiteKey} resetKey={state} />}
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-muted">
          Goes to {SUPPORT_EMAIL}. We use your details only to answer you.
        </p>
        <button type="submit" disabled={pending} className="btn btn-primary shrink-0 !px-5 !py-2.5">
          {pending ? "Sending…" : "Send message"}
        </button>
      </div>
    </form>
  );
}
