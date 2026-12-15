"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { FileIcon, GlobeIcon, MapIcon, PeopleIcon, PersonIcon, PhoneIcon, PlusIcon, ServerIcon, ShieldIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { RemoveMenu } from "@/components/settings/remove-menu";
import { RowTile, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { Switch } from "@/components/switch";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import type { OwnVisits } from "@/lib/exclusions-view";
import { ignoreLink } from "@/lib/ignore-link";
import { addExclusion, leaveOutOwn, removeExclusion, setAutoOwn, type ExclusionState } from "./actions";

export type ExclusionKind = "ip" | "path" | "country" | "hostname";
export interface ExclusionRow {
  id: string;
  kind: ExclusionKind;
  value: string;
  /** This rule leaves out the address the viewer is on now. */
  coversYou?: boolean;
  /** Kept by LogBeam from where the team uses the dashboard, rather than added by a person. */
  auto?: boolean;
}

const KINDS: { key: ExclusionKind; label: string; icon: ReactNode; placeholder: string; hint: string }[] = [
  { key: "ip", label: "IP address", icon: <ServerIcon />, placeholder: "203.0.113.7 or 203.0.113.0/24", hint: "One address, or a range in CIDR form. IPv6 works too." },
  { key: "path", label: "Page", icon: <FileIcon />, placeholder: "/admin/**", hint: "* matches within one folder, ** matches any depth." },
  { key: "country", label: "Country", icon: <MapIcon />, placeholder: "IN", hint: "Like IN for India or US for the United States." },
  { key: "hostname", label: "Hostname", icon: <GlobeIcon />, placeholder: "staging.example.com", hint: "*.example.com covers every subdomain." },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<ExclusionKind, (typeof KINDS)[number]>;

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;

/**
 * The rows of the Rules tray: your own visits in one click, the link that stops a phone or browser counting anywhere,
 * each rule with a "⋯" menu to remove it, and a row that opens the add form. Viewers see the rules without controls.
 */
export function ExclusionRules({
  siteId,
  domain,
  rules,
  own,
  auto,
  canEdit,
}: {
  siteId: string;
  domain: string;
  rules: ExclusionRow[];
  /** Where the viewer is now; null when their address is unknown. */
  own: OwnVisits | null;
  /** The team's own visits are left out automatically. */
  auto: boolean;
  canEdit: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <>
      {canEdit && <AutoOwnRow siteId={siteId} on={auto} />}
      {canEdit && !auto && own && <YourVisitsRow siteId={siteId} own={own} />}
      <DeviceRow domain={domain} />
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
            <RuleRow siteId={siteId} rule={r} canEdit={canEdit} />
          </motion.div>
        ))}
      </AnimatePresence>
      {canEdit && <AddRuleRow siteId={siteId} />}
    </>
  );
}

/** One rule: what it matches and its kind, with Remove in the "⋯" menu. */
function RuleRow({ siteId, rule, canEdit }: { siteId: string; rule: ExclusionRow; canEdit: boolean }) {
  const [state, remove] = useActionState<ExclusionState, FormData>(removeExclusion, {});
  const yours = rule.kind === "ip" && rule.coversYou;
  const where = rule.value.includes("/") ? "covers where you are now" : "your current address";
  const how = rule.auto ? " · automatic, from your team using LogBeam" : "";
  return (
    <SettingsRow
      icon={<RowTile>{KIND[rule.kind].icon}</RowTile>}
      title={rule.kind === "country" ? `${countryFlag(rule.value)} ${countryName(rule.value)}` : <code className="font-mono text-[0.82rem]">{rule.value}</code>}
      hint={state.error ? <span className="text-critical">{state.error}</span> : `${KIND[rule.kind].label}${how}${yours ? ` · ${where}` : ""}`}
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

/** What the automatic switch row says, on and off. */
export function autoOwnHint(on: boolean): string {
  return on
    ? "On. Wherever you or your team use LogBeam, at home, at work or on mobile data, that network is left out, and it follows you when your provider changes your address."
    : "Your provider can change your address overnight, so a rule added today can stop working tomorrow. Turn this on and the network you use LogBeam from stays left out, on every device.";
}

/**
 * "Leave out your team automatically": one switch instead of adding your address again every day. While it is on, each
 * open dashboard reports its network (OwnNetworkPing), and LogBeam keeps a rule for it that lapses once unused.
 */
function AutoOwnRow({ siteId, on }: { siteId: string; on: boolean }) {
  const [value, setValue] = useState(on);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => setValue(on), [on]);
  const change = (next: boolean) => {
    setValue(next);
    setError(null);
    start(async () => {
      const r = await setAutoOwn(siteId, next);
      if (r.error) {
        setValue(!next);
        setError(r.error);
      }
    });
  };
  return (
    <SettingsRow
      icon={<RowTile><PeopleIcon width={16} height={16} /></RowTile>}
      title="Leave out your team automatically"
      hint={error ? <span className="text-critical">{error}</span> : autoOwnHint(value)}
      control={<Switch checked={value} onChange={change} disabled={pending} label="Leave out your team automatically" />}
    />
  );
}

/** What the "Your own visits" row says: what is left out now, and what the button would leave out. */
export function ownVisitsHint(own: OwnVisits): string {
  const { ip, network, coverage, replaces } = own;
  if (coverage === "lasting") {
    return network
      ? `Left out: your network ${network}, so your phone and laptop stay left out here even as their address changes every day.`
      : `Left out: visits from ${ip}, where you are now, are not counted.`;
  }
  if (!network) return `You are on ${ip} right now. Leave it out so your own browsing does not count.`;
  const tidy = replaces > 1 ? ` It replaces the ${replaces} single addresses below.` : replaces === 1 ? " It replaces the single address below." : "";
  return coverage === "today"
    ? `Only today's address is left out. Your devices pick a new IPv6 address every day, so leave out your network ${network} instead.${tidy}`
    : `You are on ${network} right now. Your devices pick a new address in it every day, so leave out the whole network.${tidy}`;
}

/** "Your own visits": leave out where you are now in one click (your whole network on IPv6). */
function YourVisitsRow({ siteId, own }: { siteId: string; own: OwnVisits }) {
  const [state, add, adding] = useActionState<ExclusionState, FormData>(leaveOutOwn, {});
  const done = own.coverage === "lasting";
  return (
    <SettingsRow
      icon={<RowTile><PersonIcon width={16} height={16} /></RowTile>}
      title="Your own visits"
      compact={done}
      hint={state.error ?? ownVisitsHint(own)}
      control={
        done ? (
          <StatusPill tone="good">Left out</StatusPill>
        ) : (
          <form action={add}>
            <input type="hidden" name="siteId" value={siteId} />
            <button type="submit" disabled={adding} className="btn btn-sm">
              {adding ? "Leaving out…" : own.network ? "Leave out network" : "Leave out"}
            </button>
          </form>
        )
      }
    />
  );
}

/**
 * A link that stops one browser counting, on any network: a phone on mobile data, a laptop in a café. The tracker on
 * the site keeps the choice in that browser's storage, so it lasts until the site's data is cleared.
 */
function DeviceRow({ domain }: { domain: string }) {
  const link = ignoreLink(domain);
  return (
    <DisclosureRow
      icon={<RowTile><PhoneIcon width={16} height={16} /></RowTile>}
      title="Your phone and other browsers"
      hint="Left out on any network, mobile data too. Open a link once in each browser you use."
      label="Get link"
    >
      <div className="flex items-center gap-2">
        <code className="field flex min-w-0 flex-1 items-center break-all font-mono text-[0.8rem]">{link}</code>
        <CopyButton text={link} label="Copy link" />
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Open it once on each phone, tablet and browser you use. That browser is then never counted on {domain}, wherever it is. A private window, or clearing the site&apos;s data, counts it again.
      </p>
      <p className="text-xs leading-relaxed text-muted">
        To be counted again, open <code className="font-mono text-ink">{ignoreLink(domain, "count")}</code>.
      </p>
    </DisclosureRow>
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
