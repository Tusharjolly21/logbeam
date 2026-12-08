"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useState } from "react";
import { Notice } from "@/components/card";
import { IconTile } from "@/components/icon-tile";
import { DownloadIcon, EyeIcon, PersonIcon, TrashIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { formatCount } from "@/lib/format";
import { deleteSubjectData, type PrivacyDeleteState } from "./actions";

type Kind = "user" | "visitor";

const KINDS: Record<Kind, { label: string; placeholder: string; hint: string }> = {
  user: {
    label: "Signed-in user",
    placeholder: "Your own user id, e.g. usr_8f2a91",
    hint: 'The id your app passes to logbeam("identify", id). Covers every device linked to it and its server events.',
  },
  visitor: {
    label: "Anonymous visitor",
    placeholder: "Anonymous id, e.g. 3f1c9b0e6a2d4c7f",
    hint: "Ask the person to run logbeam(\"visitorId\") in their browser's console on your site, or copy it from the Visitors page. Covers that one device.",
  },
};

const SPRING = { type: "spring", stiffness: 400, damping: 34, mass: 0.75 } as const;

export function PrivacyRequestForm({ siteId, initialKind, initialId }: { siteId: string; initialKind: Kind; initialId: string }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [id, setId] = useState(initialId);
  const [confirm, setConfirm] = useState("");
  const [state, remove, deleting] = useActionState<PrivacyDeleteState, FormData>(deleteSubjectData, {});
  const reduce = useReducedMotion();
  const trimmed = id.trim();
  const exportHref = `/api/sites/${encodeURIComponent(siteId)}/privacy/export?kind=${kind}&id=${encodeURIComponent(trimmed)}`;
  const matches = trimmed !== "" && confirm.trim() === trimmed;

  return (
    <div className="mt-5 space-y-5">
      <div className="space-y-3">
        <Segmented
          label="Whose data"
          items={[
            { key: "user", label: KINDS.user.label, icon: <PersonIcon /> },
            { key: "visitor", label: KINDS.visitor.label, icon: <EyeIcon /> },
          ]}
          value={kind}
          onChange={(k) => setKind(k as Kind)}
        />
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          maxLength={128}
          placeholder={KINDS[kind].placeholder}
          aria-label={kind === "user" ? "User id" : "Anonymous id"}
          className="field w-full font-mono text-sm"
          autoComplete="off"
          spellCheck={false}
        />
        <p className="text-xs leading-relaxed text-muted">{KINDS[kind].hint}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="inset flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2.5">
            <IconTile size="sm" tone="blue">
              <DownloadIcon />
            </IconTile>
            <p className="text-sm font-medium">Download their data</p>
          </div>
          <p className="flex-1 text-xs leading-relaxed text-muted">A JSON file with every stored event, the devices linked to them and their traits, ready to send for an access request.</p>
          {trimmed ? (
            <a href={exportHref} download className="btn btn-sm self-start">
              <DownloadIcon width={14} height={14} />
              Download JSON
            </a>
          ) : (
            <button type="button" disabled className="btn btn-sm self-start">
              <DownloadIcon width={14} height={14} />
              Download JSON
            </button>
          )}
        </div>

        <form action={remove} className="inset flex flex-col gap-3 p-4 ring-1 ring-critical/20">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={trimmed} />
          <div className="flex items-center gap-2.5">
            <IconTile size="sm" tone="red">
              <TrashIcon />
            </IconTile>
            <p className="text-sm font-medium">Delete their data</p>
          </div>
          <p className="text-xs leading-relaxed text-muted">For an erasure request. Removes their events, device links and traits from every report. This cannot be undone.</p>
          <input
            name="confirm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type the id again to confirm"
            aria-label="Type the id again to confirm"
            className="field w-full font-mono text-sm"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" disabled={deleting || !matches} className="btn btn-sm btn-danger self-start">
            <TrashIcon width={14} height={14} />
            {deleting ? "Deleting…" : "Delete permanently"}
          </button>
        </form>
      </div>

      <AnimatePresence initial={false} mode="wait">
        {state.error ? (
          <motion.div key="error" initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <Notice tone="critical" role="alert">
              {state.error}
            </Notice>
          </motion.div>
        ) : state.deleted ? (
          <motion.div key="done" initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <Notice tone="good" title="Deletion started.">
              {deletedSummary(state.deleted)}
            </Notice>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** "Removing 8 events and 2 device links. …", naming only what matched. */
function deletedSummary(d: { events: number; links: number; traits: number }): string {
  const parts = [
    [d.events, "event", "events"],
    [d.links, "device link", "device links"],
    [d.traits, "trait", "traits"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, one, many]) => `${formatCount(n as number)} ${n === 1 ? one : many}`);
  if (parts.length === 0) return "Nothing was stored for this id.";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `Removing ${list}. They leave every report within a few minutes.`;
}
