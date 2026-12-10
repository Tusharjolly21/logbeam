"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { FileIcon, GlobeIcon, MapIcon, PersonIcon, PlusIcon, ServerIcon, ShieldIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { RemoveMenu } from "@/components/settings/remove-menu";
import { RowTile, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { addExclusion, removeExclusion, type ExclusionState } from "./actions";

export type ExclusionKind = "ip" | "path" | "country" | "hostname";
export interface ExclusionRow {
  id: string;
  kind: ExclusionKind;
  value: string;
}

const KINDS: { key: ExclusionKind; label: string; icon: ReactNode; placeholder: string; hint: string }[] = [
  { key: "ip", label: "IP address", icon: <ServerIcon />, placeholder: "203.0.113.7 or 203.0.113.0/24", hint: "One address, or a range in CIDR form. IPv6 works too." },
  { key: "path", label: "Page", icon: <FileIcon />, placeholder: "/admin/**", hint: "* matches within one folder, ** matches any depth." },
  { key: "country", label: "Country", icon: <MapIcon />, placeholder: "IN", hint: "Like IN for India or US for the United States." },
  { key: "hostname", label: "Hostname", icon: <GlobeIcon />, placeholder: "staging.example.com", hint: "*.example.com covers every subdomain." },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<ExclusionKind, (typeof KINDS)[number]>;

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;

/** Whether one of the rules is exactly this address (a bare IP, /32 or /128). */
export function listsAddress(rules: readonly ExclusionRow[], ip: string): boolean {
  return rules.some((r) => r.kind === "ip" && (r.value === ip || r.value === `${ip}/32` || r.value === `${ip}/128`));
}

/**
 * The rows of the Rules tray: your own visits in one click, each rule with a "⋯" menu to remove it, and a row that
 * opens the add form. Viewers see the rules without controls.
 */
export function ExclusionRules({ siteId, rules, yourIp, canEdit }: { siteId: string; rules: ExclusionRow[]; yourIp: string | null; canEdit: boolean }) {
  const reduce = useReducedMotion();
  return (
    <>
      {canEdit && yourIp && <YourVisitsRow siteId={siteId} ip={yourIp} listed={listsAddress(rules, yourIp)} />}
      {rules.length === 0 && (
        <SettingsRow icon={<RowTile><ShieldIcon width={16} height={16} /></RowTile>} title="No rules yet" hint="Every visit to this site is counted." />
      )}
      <AnimatePresence initial={false}>
        {rules.map((r) => (
          <motion.div
            key={r.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={SPRING}
          >
            <RuleRow siteId={siteId} rule={r} yourIp={yourIp} canEdit={canEdit} />
          </motion.div>
        ))}
      </AnimatePresence>
      {canEdit && <AddRuleRow siteId={siteId} />}
    </>
  );
}

/** One rule: what it matches and its kind, with Remove in the "⋯" menu. */
function RuleRow({ siteId, rule, yourIp, canEdit }: { siteId: string; rule: ExclusionRow; yourIp: string | null; canEdit: boolean }) {
  const [state, remove] = useActionState<ExclusionState, FormData>(removeExclusion, {});
  const yours = rule.kind === "ip" && yourIp !== null && rule.value.split("/")[0] === yourIp;
  return (
    <SettingsRow
      icon={<RowTile>{KIND[rule.kind].icon}</RowTile>}
      title={rule.kind === "country" ? `${countryFlag(rule.value)} ${countryName(rule.value)}` : <code className="font-mono text-[0.82rem]">{rule.value}</code>}
      hint={state.error ? <span className="text-critical">{state.error}</span> : `${KIND[rule.kind].label}${yours ? " · your current address" : ""}`}
      compact
      control={
        canEdit && (
          <RemoveMenu
            label={`More actions for ${rule.value}`}
            itemLabel="Remove rule"
            action={remove}
            title="Remove this rule?"
            subject={rule.value}
            description="Visits that match it will count again from now on. The ones it already left out were never stored, so they do not come back."
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="id" value={rule.id} />
          </RemoveMenu>
        )
      }
    />
  );
}

/** "Your own visits": leave out the address you are on now, in one click. */
function YourVisitsRow({ siteId, ip, listed }: { siteId: string; ip: string; listed: boolean }) {
  const [state, add, adding] = useActionState<ExclusionState, FormData>(addExclusion, {});
  return (
    <SettingsRow
      icon={<RowTile><PersonIcon width={16} height={16} /></RowTile>}
      title="Your own visits"
      compact={listed}
      hint={state.error ?? (listed ? `Left out: visits from ${ip}, where you are now, are not counted.` : `You are on ${ip} right now. Leave it out so your own browsing does not count.`)}
      control={
        listed ? (
          <StatusPill tone="good">Left out</StatusPill>
        ) : (
          <form action={add}>
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="kind" value="ip" />
            <input type="hidden" name="value" value={ip} />
            <button type="submit" disabled={adding} className="btn btn-sm">
              {adding ? "Leaving out…" : "Leave out"}
            </button>
          </form>
        )
      }
    />
  );
}

/** The last row: opens the form to add any rule, and folds away again once it is added. */
function AddRuleRow({ siteId }: { siteId: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ExclusionKind>("ip");
  const [state, add, adding] = useActionState<ExclusionState, FormData>(addExclusion, {});
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!state.added) return;
    setValue("");
    setOpen(false);
  }, [state.added]);

  return (
    <DisclosureRow
      icon={<RowTile><PlusIcon width={16} height={16} /></RowTile>}
      title="Add a rule"
      hint="An IP address, a page, a country or a hostname"
      label="Add rule"
      open={open}
      onOpenChange={setOpen}
    >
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
          <button type="submit" disabled={adding || !value.trim()} className="btn btn-primary btn-sm shrink-0 self-center">
            {adding ? "Adding…" : "Add rule"}
          </button>
        </div>
        <p className="text-xs text-muted">{KIND[kind].hint}</p>
        {state.error && (
          <p role="alert" className="text-sm text-critical">
            {state.error}
          </p>
        )}
      </form>
    </DisclosureRow>
  );
}
