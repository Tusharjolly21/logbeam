"use client";

import { useActionState } from "react";
import { createSite, type SiteFormState } from "../actions";

const input = "mt-1 block w-full rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";

export function NewSiteForm() {
  const [state, action, pending] = useActionState<SiteFormState, FormData>(createSite, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className="text-sm font-medium">Domain</span>
        <input name="domain" required placeholder="example.com" defaultValue={v.domain} autoComplete="off" className={input} />
        <span className="mt-1 block text-xs text-muted">Without https:// or a path. example.com covers www.example.com too.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Name <span className="font-normal text-muted">(optional)</span></span>
        <input name="name" maxLength={100} placeholder="Shown in the site switcher" defaultValue={v.name} className={input} />
      </label>
      <fieldset>
        <legend className="text-sm font-medium">Tracking mode</legend>
        <div className="mt-2 space-y-2">
          <ModeOption value="private" checked={(v.mode ?? "private") === "private"} title="Private (recommended)" body="No cookies or storage. Visitors are counted with a daily-rotating anonymous hash, so no consent banner is needed in most places." />
          <ModeOption value="product" checked={v.mode === "product"} title="Product" body="Keeps an anonymous id in the browser so you can follow visitors across days and call identify(). May need consent." />
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded-md bg-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Adding…" : "Add site"}
      </button>
    </form>
  );
}

function ModeOption({ value, checked, title, body }: { value: string; checked: boolean; title: string; body: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-[:checked]:border-accent">
      <input type="radio" name="mode" value={value} defaultChecked={checked} className="mt-0.5 accent-[var(--accent)]" />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted">{body}</span>
      </span>
    </label>
  );
}
