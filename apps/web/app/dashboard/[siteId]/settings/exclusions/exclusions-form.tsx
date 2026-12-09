"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { IconTile } from "@/components/icon-tile";
import { FileIcon, GlobeIcon, MapIcon, PlusIcon, ServerIcon, TrashIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import type { Tone } from "@/lib/dashboard/marks";
import { addExclusion, removeExclusion, type ExclusionState } from "./actions";

export type ExclusionKind = "ip" | "path" | "country" | "hostname";
export interface ExclusionRow {
  id: string;
  kind: ExclusionKind;
  value: string;
}

const KINDS: { key: ExclusionKind; label: string; icon: ReactNode; tone: Tone; placeholder: string; hint: string }[] = [
  { key: "ip", label: "IP address", icon: <ServerIcon />, tone: "blue", placeholder: "203.0.113.7 or 203.0.113.0/24", hint: "One address, or a range in CIDR form. IPv6 works too." },
  { key: "path", label: "Page", icon: <FileIcon />, tone: "purple", placeholder: "/admin/**", hint: "* matches within one folder, ** matches any depth." },
  { key: "country", label: "Country", icon: <MapIcon />, tone: "green", placeholder: "IN", hint: "Like IN for India or US for the United States." },
  { key: "hostname", label: "Hostname", icon: <GlobeIcon />, tone: "orange", placeholder: "staging.example.com", hint: "*.example.com covers every subdomain." },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<ExclusionKind, (typeof KINDS)[number]>;

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;

/** The rules list and the add form: owners and admins only (viewers see the list without controls). */
export function ExclusionsForm({ siteId, rules, yourIp, canEdit }: { siteId: string; rules: ExclusionRow[]; yourIp: string | null; canEdit: boolean }) {
  const [kind, setKind] = useState<ExclusionKind>("ip");
  const [state, add, adding] = useActionState<ExclusionState, FormData>(addExclusion, {});
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();
  const yourIpListed = yourIp !== null && rules.some((r) => r.kind === "ip" && (r.value === yourIp || r.value === `${yourIp}/32` || r.value === `${yourIp}/128`));

  useEffect(() => {
    if (state.added) setValue("");
  }, [state.added]);

  return (
    <div className="mt-5 space-y-5">
      {canEdit && (
        <form action={add} className="space-y-3">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="kind" value={kind} />
          <Segmented
            label="What to exclude"
            items={KINDS.map((k) => ({ key: k.key, label: k.label, icon: k.icon }))}
            value={kind}
            onChange={(k) => {
              setKind(k as ExclusionKind);
              input.current?.focus();
            }}
          />
          <div className="flex gap-2">
            <input
              ref={input}
              name="value"
              required
              maxLength={200}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={KIND[kind].placeholder}
              aria-label={KIND[kind].label}
              className="field min-w-0 flex-1 font-mono text-sm"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" disabled={adding || !value.trim()} className="btn btn-primary shrink-0">
              <PlusIcon width={15} height={15} />
              {adding ? "Adding…" : "Add rule"}
            </button>
          </div>
          <p className="text-xs text-muted">{KIND[kind].hint}</p>
          {yourIp && !yourIpListed && kind === "ip" && (
            <button type="button" className="btn btn-sm" onClick={() => setValue(yourIp)}>
              <ServerIcon width={14} height={14} />
              Use my IP address ({yourIp})
            </button>
          )}
          {state.error && (
            <p role="alert" className="text-sm text-critical">
              {state.error}
            </p>
          )}
        </form>
      )}

      {rules.length === 0 ? (
        <div className="inset flex items-center gap-3 px-4 py-5 text-sm text-muted">
          <IconTile size="sm">
            <ServerIcon />
          </IconTile>
          No rules yet. Every visit to this site is counted.
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] ring-1 ring-line">
          <AnimatePresence initial={false}>
            {rules.map((r) => (
              <motion.li
                key={r.id}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
                transition={SPRING}
                className="flex items-center gap-3 bg-surface-1 px-4 py-3"
              >
                <IconTile size="sm" tone={KIND[r.kind].tone}>
                  {KIND[r.kind].icon}
                </IconTile>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.kind === "country" ? `${countryFlag(r.value)} ${countryName(r.value)}` : <code className="font-mono text-[0.82rem]">{r.value}</code>}</p>
                  <p className="text-xs text-muted">
                    {KIND[r.kind].label}
                    {r.kind === "ip" && yourIp && r.value.split("/")[0] === yourIp ? " · your current address" : ""}
                  </p>
                </div>
                {canEdit && <RemoveButton siteId={siteId} id={r.id} label={r.value} />}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function RemoveButton({ siteId, id, label }: { siteId: string; id: string; label: string }) {
  const [state, remove, removing] = useActionState<ExclusionState, FormData>(removeExclusion, {});
  return (
    <span className="shrink-0">
      <ConfirmDelete
        action={remove}
        title="Remove this rule?"
        subject={label}
        description="Visits that match it will count again from now on. The ones it already left out were never stored, so they do not come back."
        confirmLabel="Remove"
        pendingLabel="Removing…"
        trigger={
          <button disabled={removing} className="btn btn-sm text-muted hover:text-critical" aria-label={`Remove ${label}`} title={state.error ?? "Remove"}>
            <TrashIcon width={14} height={14} />
          </button>
        }
      >
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="id" value={id} />
      </ConfirmDelete>
    </span>
  );
}
