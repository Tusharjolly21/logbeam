"use client";

import { useActionState, useState } from "react";
import type { MemberActionState } from "./actions";

type Action = (prev: MemberActionState, form: FormData) => Promise<MemberActionState>;

function Feedback({ state }: { state: MemberActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-critical">
        {state.error}
      </p>
    );
  }
  return state.done ? (
    <p role="status" className="text-sm text-good">
      {state.done}
    </p>
  ) : null;
}

export function InviteForm({ action, roles }: { action: Action; roles: { value: string; label: string; help: string }[] }) {
  const [state, run, pending] = useActionState(action, {});
  const [role, setRole] = useState(roles.at(-1)?.value ?? "viewer");
  return (
    <form action={run} className="mt-4 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1">
          <span className="text-sm font-medium">Email</span>
          <input name="email" type="email" required maxLength={254} placeholder="teammate@company.com" className="field mt-1.5" key={state.done} />
        </label>
        <label className="block sm:w-40">
          <span className="text-sm font-medium">Role</span>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className="field mt-1.5">
            {roles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? "Sending…" : "Send invitation"}
        </button>
      </div>
      <p className="text-xs text-muted">{roles.find((r) => r.value === role)?.help}</p>
      <Feedback state={state} />
    </form>
  );
}

/**
 * One button that runs a server action with hidden fields. With `confirm`, the first click only
 * asks, and the second click (on "Yes, …") runs it, so nothing destructive happens by accident.
 */
export function ActionButton({
  action,
  fields,
  label,
  confirm,
  tone = "default",
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  tone?: "default" | "danger";
}) {
  const [state, run, pending] = useActionState(action, {});
  const [asking, setAsking] = useState(false);
  const cls = `btn btn-sm ${tone === "danger" ? "btn-danger" : ""}`;
  return (
    <form action={run} className="flex flex-wrap items-center justify-end gap-2">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {confirm && !asking ? (
        <button type="button" className={cls} onClick={() => setAsking(true)}>
          {label}
        </button>
      ) : (
        <>
          {confirm && <span className="text-xs text-muted">{confirm}</span>}
          <button type="submit" disabled={pending} className={cls}>
            {pending ? "Working…" : confirm ? `Yes, ${label.toLowerCase()}` : label}
          </button>
          {confirm && (
            <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>
              Cancel
            </button>
          )}
        </>
      )}
      {state.error && (
        <p role="alert" className="basis-full text-right text-xs text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** A role picker that saves as soon as it changes. */
export function RoleSelect({ action, userId, role, roles }: { action: Action; userId: string; role: string; roles: { value: string; label: string }[] }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="flex flex-col items-end gap-1">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        disabled={pending}
        aria-label="Role"
        className="field !w-auto !py-1.5 text-sm"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {roles.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      {state.error && (
        <p role="alert" className="text-xs text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
