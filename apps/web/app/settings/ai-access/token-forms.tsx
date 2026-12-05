"use client";

import { useActionState } from "react";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { createToken, revokeToken, type TokenFormState } from "./actions";

const input = "field mt-1.5";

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
      <div className="mt-4 space-y-4">
        <Notice tone="good" title={`${state.name} is ready.`}>
          Copy the token now. LogBeam only keeps a hash, so it cannot be shown again.
        </Notice>
        <CodeBlock label="Token" text={state.secret} />
        <CodeBlock label="Claude Code" text={claude} />
        <CodeBlock label="Cursor (~/.cursor/mcp.json)" text={cursor} />
        <p className="text-xs text-muted">
          Other clients: add a remote MCP server with URL <code className="text-ink">{endpoint}</code> and the header{" "}
          <code className="text-ink">Authorization: Bearer &lt;token&gt;</code>.
        </p>
        <a href="/settings/ai-access" className="btn btn-sm">
          Done
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="mt-4 space-y-5">
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" required maxLength={80} placeholder="Claude on my laptop" className={input} />
      </label>
      <fieldset>
        <legend className="text-sm font-medium">Sites it can read</legend>
        <div className="mt-2 space-y-1.5">
          {sites.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-sm transition-colors hover:border-line-strong has-[:checked]:border-accent/50 has-[:checked]:bg-accent/[0.05]">
              <input type="checkbox" name="siteIds" value={s.id} defaultChecked={sites.length === 1} className="size-4 accent-[var(--accent)]" />
              <span>{s.name}</span>
              {s.name !== s.domain && <span className="text-muted">{s.domain}</span>}
            </label>
          ))}
        </div>
        <span className="mt-2 block text-xs text-muted">Sites you add later are not included. The token cannot see anything else.</span>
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
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Creating…" : "Create token"}
      </button>
    </form>
  );
}

export function RevokeButton({ tokenId, name }: { tokenId: string; name: string }) {
  return (
    <form action={revokeToken}>
      <input type="hidden" name="tokenId" value={tokenId} />
      <button type="submit" aria-label={`Revoke ${name}`} className="btn btn-danger btn-sm">
        Revoke
      </button>
    </form>
  );
}
