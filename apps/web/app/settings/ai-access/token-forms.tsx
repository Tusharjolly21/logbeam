"use client";

import { useActionState } from "react";
import { CopyButton } from "@/components/copy-button";
import { createToken, revokeToken, type TokenFormState } from "./actions";

const input = "mt-1 block w-full rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";

export function CreateTokenForm({
  sites,
  expiryChoices,
  endpoint,
}: {
  sites: { id: string; name: string; domain: string }[];
  expiryChoices: { value: string; label: string }[];
  endpoint: string;
}) {
  const [state, action, pending] = useActionState<TokenFormState, FormData>(createToken, {});

  if (state.secret) {
    const claude = `claude mcp add --transport http logbeam ${endpoint} --header "Authorization: Bearer ${state.secret}"`;
    const cursor = JSON.stringify({ mcpServers: { logbeam: { url: endpoint, headers: { Authorization: `Bearer ${state.secret}` } } } }, null, 2);
    return (
      <div role="status" className="mt-3 space-y-4">
        <p className="rounded-md border border-good/40 bg-good/5 p-3 text-sm">
          <span className="font-medium">{state.name} is ready.</span> Copy the token now. LogBeam only keeps a hash, so it cannot be shown again.
        </p>
        <Snippet label="Token" text={state.secret} />
        <Snippet label="Claude Code" text={claude} />
        <Snippet label="Cursor (~/.cursor/mcp.json)" text={cursor} />
        <p className="text-xs text-muted">
          Other clients: add a remote MCP server with URL <code className="text-ink">{endpoint}</code> and the header{" "}
          <code className="text-ink">Authorization: Bearer &lt;token&gt;</code>.
        </p>
        <a href="/settings/ai-access" className="inline-block text-sm text-accent hover:underline">
          Done
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="mt-3 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" required maxLength={80} placeholder="Claude on my laptop" className={input} />
      </label>
      <fieldset>
        <legend className="text-sm font-medium">Sites it can read</legend>
        <div className="mt-1 space-y-1">
          {sites.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="siteIds" value={s.id} defaultChecked={sites.length === 1} />
              <span>{s.name}</span>
              {s.name !== s.domain && <span className="text-muted">{s.domain}</span>}
            </label>
          ))}
        </div>
        <span className="mt-1 block text-xs text-muted">Sites you add later are not included. The token cannot see anything else.</span>
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium">Expires</span>
        <select name="expiry" defaultValue="90" className={input}>
          {expiryChoices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Creating…" : "Create token"}
      </button>
    </form>
  );
}

function Snippet({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted">{label}</span>
        <CopyButton text={text} />
      </div>
      <pre className="mt-1 overflow-x-auto rounded-lg bg-surface-0 p-3 text-xs leading-relaxed">
        <code>{text}</code>
      </pre>
    </div>
  );
}

export function RevokeButton({ tokenId, name }: { tokenId: string; name: string }) {
  return (
    <form action={revokeToken}>
      <input type="hidden" name="tokenId" value={tokenId} />
      <button type="submit" aria-label={`Revoke ${name}`} className="rounded-md border border-line px-2.5 py-1 text-xs font-medium text-critical hover:border-critical">
        Revoke
      </button>
    </form>
  );
}
