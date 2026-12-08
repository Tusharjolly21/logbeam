"use client";

import type { ShareCard } from "@logbeam/sites";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useActionState, useEffect, useRef, useState, useTransition, type ComponentType, type ReactNode, type SVGProps } from "react";
import { CopyButton } from "@/components/copy-button";
import { IconChoice } from "@/components/icon-choice";
import { BanIcon, ChartIcon, CheckIcon, ClockIcon, CodeIcon, CursorIcon, FileIcon, GlobeIcon, LinkIcon, LockIcon, MonitorIcon } from "@/components/icons";
import { Segmented } from "@/components/segmented";
import { embedSnippet, MIN_SHARE_PASSWORD, SHARE_CARD_INFO, type EmbedTheme } from "@/lib/share-ui";
import { saveShareOptions, saveSharePassword, type ShareOptionsState } from "./share-actions";

export interface ShareOptionsView {
  token: string;
  /** Every card a link can show, in page order (SHARE_CARDS, passed in so the package stays on the server). */
  all: readonly ShareCard[];
  cards: ShareCard[];
  hasPassword: boolean;
  embed: boolean;
}

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
const CARD_ICONS: Record<ShareCard, Icon> = { chart: ChartIcon, pages: FileIcon, sources: LinkIcon, devices: MonitorIcon, countries: GlobeIcon, events: CursorIcon, active_times: ClockIcon };
const SHOW_HIDE = [
  { key: "show", label: "Show", icon: <CheckIcon width={14} height={14} /> },
  { key: "hide", label: "Hide", icon: <BanIcon width={14} height={14} /> },
] as const;
const ALLOW_BLOCK = [
  { key: "show", label: "Allow", icon: <CheckIcon width={14} height={14} /> },
  { key: "hide", label: "Don't allow", icon: <BanIcon width={14} height={14} /> },
] as const;

/** One setting: an icon on a soft tile, a name and a muted line, and its control at the end. */
function Row({ icon: I, title, hint, children }: { icon: Icon; title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-[var(--text-primary)]" aria-hidden>
        <I width={16} height={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">{title}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Group({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-medium">
        {title}
        {count !== undefined && <span className="ml-1.5 font-normal text-muted">{count}</span>}
      </h3>
      <div className="tray mt-2">
        <div className="tray-body divide-y divide-[var(--border)]">{children}</div>
      </div>
    </div>
  );
}

/** A panel that opens under a row with a spring. */
function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 38 }}
          className="overflow-hidden"
        >
          <div className="px-4 pb-4 pl-[4.25rem]">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * What the public link shows and who can open it, as icon rows: show or hide each card (saved as it flips), a
 * password, and embedding with a ready-to-paste snippet. A password and embedding exclude each other.
 */
export function ShareOptionsForm({ siteId, view }: { siteId: string; view: ShareOptionsView }) {
  const [cards, setCards] = useState<ShareCard[]>(view.cards);
  const [embed, setEmbed] = useState(view.embed);
  const [saved, save] = useActionState<ShareOptionsState, FormData>(saveShareOptions, {});
  const [pw, savePassword, savingPassword] = useActionState<ShareOptionsState, FormData>(saveSharePassword, {});
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [theme, setTheme] = useState<EmbedTheme>("auto");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  // The server's word wins after each save (a password turns embedding off).
  useEffect(() => {
    setCards(view.cards);
    setEmbed(view.embed);
  }, [view.cards, view.embed]);
  const pwForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (pw.saved) {
      setEditing(false);
      pwForm.current?.reset();
    }
  }, [pw.saved]);

  const submit = (next: { cards: ShareCard[]; embed: boolean }) => {
    const fd = new FormData();
    fd.set("siteId", siteId);
    for (const c of next.cards) fd.append("cards", c);
    if (next.embed) fd.set("embed", "on");
    startTransition(() => save(fd));
  };
  const toggleCard = (card: ShareCard, on: boolean) => {
    const next = view.all.filter((c) => (c === card ? on : cards.includes(c)));
    if (next.length === 0) return;
    setCards(next);
    submit({ cards: next, embed });
  };
  const toggleEmbed = (on: boolean) => {
    setEmbed(on);
    submit({ cards, embed: on });
  };
  const snippet = origin ? embedSnippet(origin, view.token, theme) : "";

  return (
    <div className="mt-6 space-y-6">
      <div>
        <Group title="On the page" count={cards.length}>
          {view.all.map((card) => {
            const on = cards.includes(card);
            return (
              <Row key={card} icon={CARD_ICONS[card]} title={SHARE_CARD_INFO[card].label} hint={SHARE_CARD_INFO[card].hint}>
                <IconChoice label={SHARE_CARD_INFO[card].label} options={SHOW_HIDE} value={on ? "show" : "hide"} onChange={(k) => toggleCard(card, k === "show")} disabled={on && cards.length === 1} />
              </Row>
            );
          })}
        </Group>
        <p className="mt-2 text-xs text-muted" role="status">
          {saved.error ?? (saved.saved ? "Saved. The page shows this now." : "Changes save as you choose. Keep at least one card on.")}
        </p>
      </div>

      <Group title="Who can see it">
        <Row icon={LockIcon} title="Password" hint={view.hasPassword ? "Visitors type a password before they see anything." : "Anyone with the link can open the page."}>
          <div className="flex shrink-0 items-center gap-1.5">
            {view.hasPassword && (
              <form action={savePassword}>
                <input type="hidden" name="siteId" value={siteId} />
                <input type="hidden" name="remove" value="1" />
                <button type="submit" disabled={savingPassword} className="btn btn-sm">
                  Remove
                </button>
              </form>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
              {editing ? "Cancel" : view.hasPassword ? "Change" : "Add password"}
            </button>
          </div>
        </Row>
        <Reveal open={editing}>
          <form ref={pwForm} action={savePassword} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="siteId" value={siteId} />
            <input name="password" type="password" autoComplete="new-password" minLength={MIN_SHARE_PASSWORD} required autoFocus placeholder={`At least ${MIN_SHARE_PASSWORD} characters`} className="field max-w-xs" aria-label="New password" />
            <button type="submit" disabled={savingPassword} className="btn btn-sm btn-primary">
              {savingPassword ? "Saving…" : "Save password"}
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">Changing it later signs out everyone who opened the page with the old one. It also turns embedding off.</p>
        </Reveal>
        {pw.error && (
          <p role="alert" className="px-4 py-2 text-xs text-critical">
            {pw.error}
          </p>
        )}
        <Row icon={CodeIcon} title="Embed on your website" hint={view.hasPassword ? "Remove the password first: a frame cannot ask for one." : "Show these numbers on your own site, as a live frame."}>
          <IconChoice label="Embedding" options={ALLOW_BLOCK} value={embed && !view.hasPassword ? "show" : "hide"} onChange={(k) => toggleEmbed(k === "show")} disabled={view.hasPassword} />
        </Row>
        <Reveal open={embed && !view.hasPassword}>
          <Segmented
            label="Embed theme"
            value={theme}
            onChange={(k) => setTheme(k as EmbedTheme)}
            items={[
              { key: "auto", label: "Match visitor" },
              { key: "light", label: "Light" },
              { key: "dark", label: "Dark" },
            ]}
          />
          <div className="mt-2 flex items-start gap-2">
            <code className="inset min-w-0 flex-1 break-all px-3 py-2 font-mono text-xs leading-relaxed">{snippet || "…"}</code>
            <CopyButton text={snippet} label="Copy code" />
          </div>
        </Reveal>
      </Group>
    </div>
  );
}
