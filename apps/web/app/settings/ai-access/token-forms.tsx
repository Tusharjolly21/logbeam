"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import type { AccessLevel } from "@logbeam/access-tokens";
import { useActionState, useState, type ReactNode } from "react";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { Drawer } from "@/components/drawer";
import { Segmented } from "@/components/segmented";
import { setupSnippets, type Snippet } from "@/lib/ai-access-snippets";
import { createToken, revokeToken, type TokenFormState } from "./actions";
import { BrandMark } from "@/components/brand-chip";
import { BranchIcon, KeyIcon, LinkIcon, SparkleIcon, TerminalIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import type { MarkId } from "@/lib/icons/brands";
import { Select } from "@/components/select";

interface Choice {
  value: string;
  label: string;
  help?: string;
}

const PLACEHOLDER: Record<AccessLevel, string> = { read: "Claude on my laptop", write: "Claude on my laptop", notes: "Deploys from GitHub" };

export function CreateTokenForm({
  sites,
  expiryChoices,
  accessChoices,
  mcpUrl,
  notesUrl,
}: {
  sites: { id: string; name: string; domain: string }[];
  expiryChoices: Choice[];
  accessChoices: (Choice & { value: AccessLevel })[];
  mcpUrl: string;
  notesUrl: string;
}) {
  const [state, action, pending] = useActionState<TokenFormState, FormData>(createToken, {});
  const [access, setAccess] = useState<AccessLevel>("read");
  const [closed, setClosed] = useState<string | null>(null);
  const created = state.created && state.created.secret !== closed ? state.created : null;

  return (
    <>
      <form key={state.created?.secret ?? "new"} action={action} className="mt-4 space-y-5">
        <fieldset>
          <legend className="text-sm font-medium">What it can do</legend>
          <div className="mt-2 space-y-1.5">
            {accessChoices.map((c) => (
              <label
                key={c.value}
                className="flex cursor-pointer gap-3 rounded-xl border border-line px-3.5 py-2.5 transition-colors hover:border-line-strong has-[:checked]:border-accent/50 has-[:checked]:bg-accent/[0.05]"
              >
                <input type="radio" name="access" value={c.value} checked={access === c.value} onChange={() => setAccess(c.value)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{c.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{c.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input name="name" required maxLength={80} placeholder={PLACEHOLDER[access]} className="field mt-1.5" />
        </label>
        <fieldset>
          <legend className="text-sm font-medium">Websites</legend>
          <div className="mt-2 space-y-1.5">
            {sites.map((s) => (
              <label
                key={s.id}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-sm transition-colors hover:border-line-strong has-[:checked]:border-accent/50 has-[:checked]:bg-accent/[0.05]"
              >
                <input type="checkbox" name="siteIds" value={s.id} defaultChecked={sites.length === 1} className="size-4 accent-[var(--accent)]" />
                <span className="truncate">{s.name}</span>
                {s.name !== s.domain && <span className="truncate text-muted">{s.domain}</span>}
              </label>
            ))}
          </div>
          <span className="mt-2 block text-xs text-muted">Websites you add later are not included.</span>
        </fieldset>
        <label className="block">
          <span className="text-sm font-medium">Expires</span>
          <Select name="expiry" aria-label="Expires" defaultValue="90" options={expiryChoices.map((c) => ({ value: String(c.value), label: c.label }))} className="mt-1.5 w-full" />
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-critical">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn btn-primary w-full">
          {pending ? "Creating…" : "Create token"}
        </button>
      </form>

      {created && (
        <Drawer
          label="New token"
          onClose={() => setClosed(created.secret)}
          header={
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted">{accessChoices.find((c) => c.value === created.access)?.label} token</div>
              <div className="truncate font-display text-base font-semibold tracking-tight">{created.name} is ready</div>
            </div>
          }
        >
          <Notice tone="good" title="Copy the token now">
            LogBeam only keeps a fingerprint of it, so it cannot be shown again. If you lose it, revoke it and make a new one.
          </Notice>
          <CodeBlock label="Token" text={created.secret} />
          <SetupSnippets snippets={setupSnippets({ access: created.access, secret: created.secret, mcpUrl, notesUrl, siteIds: created.siteIds })} />
          <button type="button" onClick={() => setClosed(created.secret)} className="btn">
            Done
          </button>
        </Drawer>
      )}
    </>
  );
}

/** The logo of the tool a setup snippet is for, or a terminal for a plain script. */
function snippetMark(key: string): ReactNode {
  const marks: Record<string, MarkId> = { claude: "claude", cursor: "cursor", other: "mcp", github: "github" };
  return marks[key] ? <BrandMark id={marks[key]} size={13} /> : <TerminalIcon />;
}

/** One snippet at a time, picked with pill tabs. */
export function SetupSnippets({ snippets }: { snippets: Snippet[] }) {
  const [key, setKey] = useState(snippets[0]?.key ?? "");
  const current = snippets.find((s) => s.key === key) ?? snippets[0];
  if (!current) return null;
  return (
    <div className="space-y-3">
      <Segmented label="Where to use it" value={current.key} onChange={setKey} items={snippets.map((s) => ({ key: s.key, label: s.label, icon: snippetMark(s.key) }))} />
      <p className="text-xs leading-relaxed text-muted">{current.caption}</p>
      <CodeBlock label={current.label} text={current.text} />
    </div>
  );
}

/** The "How to connect" card: setup steps with a placeholder where the token goes. */
export function ConnectGuide({ mcpUrl, notesUrl }: { mcpUrl: string; notesUrl: string }) {
  const [kind, setKind] = useState<"ai" | "pipeline">("ai");
  const snippets = setupSnippets({ access: kind === "ai" ? "read" : "notes", secret: "<token>", mcpUrl, notesUrl, siteIds: [] });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={<LinkIcon />}>How to connect</SectionTitle>
        <Segmented
          label="Connect"
          value={kind}
          onChange={(k) => setKind(k as "ai" | "pipeline")}
          items={[
            { key: "ai", label: "AI assistant", icon: <SparkleIcon /> },
            { key: "pipeline", label: "Deploy pipeline", icon: <BranchIcon /> },
          ]}
        />
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {kind === "ai" ? "Claude, Cursor, Codex or any MCP client." : "Pins a note to today's charts after each deploy, with a notes only token."} Put your token where it says
        &lt;token&gt;; a new token shows these steps with it filled in.
      </p>
      <div className="mt-4">
        <SetupSnippets key={kind} snippets={snippets} />
      </div>
    </>
  );
}

export function RevokeButton({ tokenId, name }: { tokenId: string; name: string }) {
  return (
    <ConfirmDelete
      action={revokeToken}
      title="Revoke this token?"
      subject={name}
      description="Any app or script using it loses access right away. This cannot be undone, but you can make a new token."
      confirmLabel="Revoke token"
      icon={<KeyIcon />}
      pendingLabel="Revoking…"
      trigger={
        <button aria-label={`Revoke ${name}`} className="btn btn-danger btn-sm">
          Revoke
        </button>
      }
    >
      <input type="hidden" name="tokenId" value={tokenId} />
    </ConfirmDelete>
  );
}
