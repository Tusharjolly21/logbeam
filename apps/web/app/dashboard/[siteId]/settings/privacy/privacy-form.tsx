"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useState } from "react";
import { Notice } from "@/components/card";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { DownloadIcon, EyeIcon, PersonIcon, TrashIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { RowBody, RowTile, SettingsGroup, SettingsRow } from "@/components/settings/settings-ui";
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
    hint: 'Ask the person to run logbeam("visitorId") in their browser\'s console on your site, or copy it from the Visitors page. Covers that one device.',
  },
};

const SPRING = {
  type: "spring",
  stiffness: 400,
  damping: 34,
  mass: 0.75,
} as const;

export function PrivacyRequestForm({ siteId, initialKind, initialId }: { siteId: string; initialKind: Kind; initialId: string }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [id, setId] = useState(initialId);
  const [state, remove, deleting] = useActionState<PrivacyDeleteState, FormData>(deleteSubjectData, {});
  const reduce = useReducedMotion();
  const trimmed = id.trim();
  const exportHref = `/api/sites/${encodeURIComponent(siteId)}/privacy/export?kind=${kind}&id=${encodeURIComponent(trimmed)}`;

  const download = (
    <>
      <DownloadIcon width={14} height={14} />
      Download JSON
    </>
  );

  return (
    <>
      <SettingsGroup title="Who is asking" hint="LogBeam stores no names or emails unless your site sends them with identify.">
        <SettingsRow
          icon={<RowTile>{kind === "user" ? <PersonIcon width={16} height={16} /> : <EyeIcon width={16} height={16} />}</RowTile>}
          title="Find them by"
          hint={kind === "user" ? "The id your app signs them in with" : "The id LogBeam gave one browser"}
        >
          <RowBody>
            <Segmented
              label="Whose data"
              items={[
                { key: "user", label: KINDS.user.label, icon: <PersonIcon /> },
                {
                  key: "visitor",
                  label: KINDS.visitor.label,
                  icon: <EyeIcon />,
                },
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
          </RowBody>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="What they asked for" footer="Access tokens can never delete data; deleting happens only here.">
        <SettingsRow
          icon={
            <RowTile>
              <DownloadIcon width={16} height={16} />
            </RowTile>
          }
          title="A copy of their data"
          hint="A JSON file with every stored event, the devices linked to them and their traits"
          control={
            trimmed ? (
              <a href={exportHref} download className="btn btn-sm">
                {download}
              </a>
            ) : (
              <button type="button" disabled className="btn btn-sm">
                {download}
              </button>
            )
          }
        />
        <SettingsRow
          icon={
            <RowTile>
              <TrashIcon width={16} height={16} />
            </RowTile>
          }
          title="Erase their data"
          hint="Their events, device links and traits leave every report for good"
          control={
            <ConfirmDelete
              action={remove}
              title="Delete all of their data?"
              subject={trimmed}
              description="Their events, device links and traits are removed from every report for good. This cannot be undone."
              confirmLabel="Delete permanently"
              typeToConfirm={trimmed}
              trigger={
                <button disabled={deleting || trimmed === ""} className="btn btn-sm btn-danger">
                  {deleting ? "Deleting…" : "Delete…"}
                </button>
              }
            >
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="id" value={trimmed} />
            </ConfirmDelete>
          }
        />
        <AnimatePresence initial={false} mode="wait">
          {state.error ? (
            <motion.div
              key="error"
              className="p-3"
              initial={reduce ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={SPRING}
            >
              <Notice tone="critical" role="alert">
                {state.error}
              </Notice>
            </motion.div>
          ) : state.deleted ? (
            <motion.div
              key="done"
              className="p-3"
              initial={reduce ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={SPRING}
            >
              <Notice tone="good" title="Deletion started.">
                {deletedSummary(state.deleted)}
              </Notice>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </SettingsGroup>
    </>
  );
}

/** "Removing 8 events and 2 device links. …", naming only what matched. */
export function deletedSummary(d: { events: number; links: number; traits: number }): string {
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
